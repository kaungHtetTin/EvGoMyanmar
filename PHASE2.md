# Business configuration

Office staff with the settings management permission can edit these tabs under Settings. Changes are audited and stored in the existing MySQL workspace settings. No schema migration or seed import is required.

- **Cities & areas** manages city names, pickup and drop-off instructions, map centers and optional service radii in km. A positive radius applies to map pins. Text addresses alone still need manual review.
- **Routes & fares** connects two cities in one direction. Add the reverse separately. Leave individual prices, duration or parcel limit blank to inherit the business defaults. Pause a city or route to stop new sales while retaining existing bookings. Routes used by pending, scheduled or active trips must be retained.
- **Business & parcels** controls the displayed business name, address, default seat fare, trip minutes, fee per parcel and parcel limit per booking. A limit of zero disables parcel quantities. A price of zero allows free parcels. The Office can still enter manual extras.
- **General** retains contact, payment, pricing limits, commission and policy settings.

Existing installations initially use Yangon, Mandalay, Bagan and Naypyitaw in both directions, 50,000 MMK per seat, 480 minutes and 5,000 MMK per parcel with a 20-parcel limit. Review these before opening new routes. Seat and duration defaults initialize new trips. Published fares stay unchanged. New bookings use current parcel rates. A changed quote requires review. Prior bookings retain their charges.

Run the three-role integration suite with `python3 tests/business.py` on the isolated MySQL test setup with Chromium and Playwright. It checks both booking channels, driver submission, approval, live updates, permissions, price changes, limits, map coverage, paused routes and persistence after restart.
