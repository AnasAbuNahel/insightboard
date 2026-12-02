from django.urls import path

from . import views

urlpatterns = [
    path("overview/", views.OverviewView.as_view()),
    path("filters/", views.FiltersView.as_view()),
    path("customers/", views.CustomerList.as_view()),
    path("customers/segments/", views.SegmentSummary.as_view()),
    path("customers/<int:pk>/", views.CustomerDetail.as_view()),
    path("imports/", views.ImportView.as_view()),
    path("imports/template.csv", views.template_csv),
    path("export.csv", views.ExportView.as_view()),
    path("demo-data/", views.DemoDataView.as_view()),
]
