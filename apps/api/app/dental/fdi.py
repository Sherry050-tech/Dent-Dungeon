"""FDI tooth numbering and surface rules. Pure Python, no database or web dependencies.

Adult teeth: 11-18, 21-28, 31-38, 41-48. Baby teeth: 51-55, 61-65, 71-75, 81-85.
The last digit is the position from the midline: 1-3 are front teeth (incisors, canines),
4-8 are back teeth (premolars, molars; baby teeth only go to 5).
Surfaces: M mesial, O occlusal (back teeth only), D distal, B buccal or labial, L lingual or palatal,
I incisal (front teeth only).
"""

SURFACE_ORDER = "MODBLI"


class FdiError(ValueError):
    """A tooth number or surface text that breaks the FDI rules. The message is safe to show to users."""


def is_valid_tooth_number(value) -> bool:
    if isinstance(value, bool) or not isinstance(value, int):
        return False
    quadrant, position = divmod(value, 10)
    return (1 <= quadrant <= 4 and 1 <= position <= 8) or (5 <= quadrant <= 8 and 1 <= position <= 5)


def validate_tooth_number(value) -> int:
    if not is_valid_tooth_number(value):
        raise FdiError("Use a valid FDI tooth number, for example 36")
    return value


def is_anterior(tooth_number: int) -> bool:
    """Front teeth: incisors and canines."""
    return tooth_number % 10 <= 3


def normalize_surfaces(tooth_number: int, text: str | None) -> str | None:
    """Validate surface letters for a tooth and return them in canonical M O D B L I order.

    Letters are upper-cased, checked and re-ordered, so "dom" becomes "MOD".
    Empty text means no surfaces (None).
    """
    if text is None:
        return None
    letters = text.strip().upper()
    if letters == "":
        return None
    if any(ch not in SURFACE_ORDER for ch in letters):
        raise FdiError("Surfaces can only use the letters M, O, D, B, L, I")
    if len(set(letters)) != len(letters):
        raise FdiError("Each surface can only be used once")
    front = is_anterior(tooth_number)
    if "O" in letters and front:
        raise FdiError("Front teeth have no occlusal (O) surface; use I for the incisal edge")
    if "I" in letters and not front:
        raise FdiError("Back teeth have no incisal (I) surface; use O for the chewing surface")
    return "".join(ch for ch in SURFACE_ORDER if ch in letters)