import csv

from django.core.cache import cache
from django.db.models import Q
from django.http import HttpResponse, StreamingHttpResponse
from rest_framework import filters, generics, permissions, serializers, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from . import cache as acache
from .analytics import (
    SEGMENTS,
    customers_with_stats,
    filtered,
    overview,
    reference_today,
    segment_of,
    vip_threshold,
)
from .demo import generate
from .importer import TEMPLATE, ImportFormatError, import_orders
from .models import Customer, ImportJob, Order


class OverviewView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        params = {
            k: request.query_params.get(k, "")
            for k in ("start", "end", "channel", "country", "category")
        }
        key = acache.key(request.user.id, "overview", params)
        data = cache.get(key)
        if data is None:
            data = overview(request.user, params)
            cache.set(key, data, acache.TTL)
        return Response(data)


class FiltersView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = Order.objects.filter(owner=request.user)
        return Response(
            {
                "channels": [{"value": v, "label": label} for v, label in Order.Channel.choices],
                "countries": sorted(filter(None, qs.values_list("country", flat=True).distinct())),
                "categories": sorted(qs.values_list("category", flat=True).distinct()),
                "has_data": qs.exists(),
            }
        )


class CustomerSerializer(serializers.ModelSerializer):
    orders_count = serializers.IntegerField()
    lifetime_value = serializers.DecimalField(max_digits=12, decimal_places=2, allow_null=True)
    last_order = serializers.DateField(allow_null=True)
    first_order = serializers.DateField(allow_null=True)
    segment = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = (
            "id",
            "name",
            "email",
            "country",
            "orders_count",
            "lifetime_value",
            "first_order",
            "last_order",
            "segment",
        )

    def get_segment(self, obj) -> str:
        return segment_of(obj, self.context["today"], self.context["vip"])


class CustomerList(generics.ListAPIView):
    serializer_class = CustomerSerializer
    permission_classes = [permissions.IsAuthenticated]
    ordering_fields = ("lifetime_value", "orders_count", "last_order", "name")
    ordering = ("-lifetime_value",)
    filter_backends = [filters.OrderingFilter]

    def get_queryset(self):
        qs = customers_with_stats(self.request.user)
        if q := self.request.query_params.get("search", "").strip():
            qs = qs.filter(Q(name__icontains=q) | Q(email__icontains=q))
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["today"] = reference_today(self.request.user)
        ctx["vip"] = vip_threshold(self.request.user)
        return ctx

    def list(self, request, *args, **kwargs):
        segment = request.query_params.get("segment")
        if segment and segment not in SEGMENTS:
            raise ValidationError({"segment": f"Choose one of {', '.join(SEGMENTS)}."})
        if not segment:
            return super().list(request, *args, **kwargs)
        # Segments are derived, so filter after computing them (bounded by the user's customers).
        ctx = self.get_serializer_context()
        rows = [
            c
            for c in self.filter_queryset(self.get_queryset())
            if segment_of(c, ctx["today"], ctx["vip"]) == segment
        ]
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(CustomerSerializer(page, many=True, context=ctx).data)


class SegmentSummary(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today, vip = reference_today(request.user), vip_threshold(request.user)
        counts = {k: 0 for k in SEGMENTS}
        for c in customers_with_stats(request.user):
            counts[segment_of(c, today, vip)] += 1
        return Response(
            [
                {
                    "key": k,
                    "label": k.replace("_", " ").title(),
                    "description": d,
                    "count": counts[k],
                }
                for k, d in SEGMENTS.items()
            ]
        )


class CustomerDetail(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        customer = customers_with_stats(request.user).filter(pk=pk).first()
        if customer is None:
            raise NotFound("Customer not found.")  # also for other users' customers
        ctx = {"today": reference_today(request.user), "vip": vip_threshold(request.user)}
        orders = customer.orders.order_by("-date")[:50].values(
            "external_id", "date", "channel", "product", "quantity", "revenue"
        )
        return Response(
            {"customer": CustomerSerializer(customer, context=ctx).data, "orders": list(orders)}
        )


class ImportView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "import"

    def get(self, request):
        jobs = ImportJob.objects.filter(owner=request.user)[:10]
        return Response(
            [
                {
                    "id": j.id,
                    "filename": j.filename,
                    "rows_total": j.rows_total,
                    "rows_imported": j.rows_imported,
                    "rows_skipped": j.rows_skipped,
                    "error_count": len(j.errors),
                    "created_at": j.created_at,
                }
                for j in jobs
            ]
        )

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            raise ValidationError({"file": "Choose a CSV file."})
        if not upload.name.lower().endswith(".csv"):
            raise ValidationError({"file": "Only .csv files are supported."})
        try:
            job = import_orders(request.user, upload.read(), upload.name)
        except ImportFormatError as exc:
            raise ValidationError({"file": str(exc)}) from exc
        acache.bump(request.user.id)
        return Response(
            {
                "id": job.id,
                "rows_total": job.rows_total,
                "rows_imported": job.rows_imported,
                "rows_skipped": job.rows_skipped,
                "errors": job.errors,
            },
            status=status.HTTP_201_CREATED,
        )


def template_csv(_request):
    response = HttpResponse(TEMPLATE, content_type="text/csv")
    response["Content-Disposition"] = 'attachment; filename="insightboard-template.csv"'
    return response


class _Echo:
    def write(self, value):
        return value


def _safe(value) -> str:
    """Neutralises spreadsheet formula injection (=, +, -, @) in exported cells."""
    text = str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@") else text


class ExportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs, start, end = filtered(request.user, request.query_params)
        rows = (
            qs.filter(date__range=(start, end))
            .select_related("customer")
            .order_by("date")
            .iterator(chunk_size=2000)
        )
        writer = csv.writer(_Echo())
        header = [
            "order_id",
            "date",
            "customer_name",
            "customer_email",
            "country",
            "channel",
            "product",
            "category",
            "quantity",
            "unit_price",
            "revenue",
        ]

        def stream():
            yield writer.writerow(header)
            for o in rows:
                yield writer.writerow(
                    [
                        _safe(x)
                        for x in (
                            o.external_id,
                            o.date,
                            o.customer.name,
                            o.customer.email,
                            o.country,
                            o.channel,
                            o.product,
                            o.category,
                            o.quantity,
                            o.unit_price,
                            o.revenue,
                        )
                    ]
                )

        response = StreamingHttpResponse(stream(), content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="orders-{start}-to-{end}.csv"'
        return response


class DemoDataView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "import"

    def post(self, request):
        if Order.objects.filter(owner=request.user).exists():
            raise ValidationError(
                {"detail": "Sample data can only be loaded into an empty account."}
            )
        count = generate(request.user)
        acache.bump(request.user.id)
        return Response({"orders": count}, status=status.HTTP_201_CREATED)

    def delete(self, request):
        Order.objects.filter(owner=request.user).delete()
        Customer.objects.filter(owner=request.user).delete()
        ImportJob.objects.filter(owner=request.user).delete()
        acache.bump(request.user.id)
        return Response(status=status.HTTP_204_NO_CONTENT)
