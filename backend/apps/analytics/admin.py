from django.contrib import admin

from .models import Customer, ImportJob, Order


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("external_id", "date", "customer", "channel", "product", "revenue")
    list_filter = ("channel", "category")
    list_select_related = ("customer",)
    search_fields = ("external_id", "product", "customer__email")


admin.site.register(Customer)
admin.site.register(ImportJob)
