from django.apps import AppConfig


class PropertiesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "properties"

    def ready(self):
        try:
            import properties.signals  # noqa: F401
        except ImportError:
            pass