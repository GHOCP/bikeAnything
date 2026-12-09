"""Save logged rides and pictures as Git-friendly files from the local Mac workspace."""
import base64
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = Path.home() / "Library/Application Support/bikeAnything/workspace.json"
PICTURES = ROOT / "pictures"
RIDE_DATA = ROOT / "data/rides.json"
IMAGE_FORMATS = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif",
    "image/avif": ".avif", "image/heic": ".heic", "image/heif": ".heif",
    "image/bmp": ".bmp", "image/tiff": ".tiff",
}
IMAGE_EXTENSIONS = set(IMAGE_FORMATS.values()) | {".jpeg", ".tif"}
RIDE_FIELDS = (
    "id", "bikeId", "date", "distance", "note", "durationSeconds", "activeCalories", "totalCalories",
    "averageHeartRate", "averageSpeed", "elevationGain", "averageCadence", "averagePower",
)


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", str(value).casefold()).strip("-")[:70] or "unnamed"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def write_if_changed(path, data):
    if path.exists() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def seed_ride_photos():
    seed = ROOT / "seed.js"
    if not seed.exists():
        return {}
    prefix = "window.BIKE_DATA = "
    contents = seed.read_text(encoding="utf-8").strip()
    if not contents.startswith(prefix):
        raise ValueError("Unrecognized bikeAnything seed data")
    data = json.loads(contents[len(prefix):].removesuffix(";"))
    return {str(ride["id"]): ride.get("photos", []) for ride in data["rides"]}


def export():
    state = json.loads(WORKSPACE.read_text(encoding="utf-8"))
    seed_photos = seed_ride_photos()
    known_images = {}
    for path in sorted(PICTURES.rglob("*")):
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS:
            known_images.setdefault(digest(path.read_bytes()), path)
    initial_image_count = len(known_images)

    def export_image(data, extension, folder, label):
        checksum = digest(data)
        if checksum not in known_images:
            path = PICTURES / folder / f"{label}-{checksum[:16]}{extension}"
            write_if_changed(path, data)
            known_images[checksum] = path
        return known_images[checksum].relative_to(ROOT).as_posix()

    def export_photo(photo, folder, label):
        if photo.startswith("data:"):
            header, payload = photo.split(",", 1)
            extension = IMAGE_FORMATS[header.removeprefix("data:").removesuffix(";base64")]
            data = base64.b64decode(payload, validate=True)
        else:
            path = (ROOT / photo).resolve()
            if not path.is_relative_to(ROOT / "diagrams/ride-photos") or path.suffix.lower() not in IMAGE_EXTENSIONS:
                raise ValueError("Unexpected bundled photo path")
            extension = path.suffix.lower()
            data = path.read_bytes()
        return export_image(data, extension, folder, label)

    bikes = {bike["id"]: bike for bike in state["bikes"]}
    for bike in bikes.values():
        folder = Path("bikes") / f'{slug(bike["name"])}-{slug(bike["id"])}'
        for photo in bike.get("photos", []):
            export_photo(photo, folder, "photo")
        for part in bike.get("parts", []):
            part_folder = folder / "components" / f'{slug(part["name"])}-{slug(part["id"])}'
            for photo in part.get("photos", []):
                export_photo(photo, part_folder, "photo")
            attachments = part.get("attachments", [part["attachment"]] if part.get("attachment") else [])
            for attachment in attachments:
                extension = IMAGE_FORMATS.get(attachment.get("type"), Path(attachment["name"]).suffix.lower())
                if extension in IMAGE_EXTENSIONS:
                    export_image(base64.b64decode(attachment["base64"], validate=True), extension, part_folder, "attachment")

    records = []
    for ride in state["rides"]:
        record = {key: ride[key] for key in RIDE_FIELDS if key in ride and ride[key] is not None}
        bike = bikes.get(ride["bikeId"])
        record["bikeName"] = bike["name"] if bike else ""
        photos = ride.get("photos")
        if photos is None and ride["bikeId"] == "brompton":
            photos = seed_photos.get(str(ride["id"]), [])
        if photos:
            folder = Path("rides") / f'{slug(ride["date"])}-{slug(ride["id"])}'
            record["pictures"] = [export_photo(photo, folder, "photo") for photo in photos]
        records.append(record)
    encoded = json.dumps(records, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    write_if_changed(RIDE_DATA, encoded.encode("utf-8"))
    print(f"Exported {len(records)} ride records and {len(known_images) - initial_image_count} new pictures.")


if __name__ == "__main__":
    export()
