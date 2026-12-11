from django.core.management.base import BaseCommand, CommandError

from properties.models import Property


class Command(BaseCommand):
    help = "Set a property's price (triggering SMS alerts if it's a drop) — useful for testing without waiting on a real listing edit."

    def add_arguments(self, parser):
        parser.add_argument("property_id", type=int)
        parser.add_argument("new_price", type=float)

    def handle(self, *args, **options):
        try:
            prop = Property.objects.get(pk=options["property_id"])
        except Property.DoesNotExist:
            raise CommandError(f"No property with id {options['property_id']}")

        old_price = prop.price
        prop.price = options["new_price"]
        prop.save()  # triggers the price-drop SMS hook if new_price < old_price

        if prop.price < old_price:
            self.stdout.write(self.style.SUCCESS(
                f"Price dropped: {prop.title} KSh{old_price:,.0f} → KSh{prop.price:,.0f}. "
                f"Notified any active watchers (see logs for SMS status)."
            ))
        else:
            self.stdout.write(f"Price updated: {prop.title} KSh{old_price:,.0f} → KSh{prop.price:,.0f} (not a drop, no SMS sent).")
