if "." in __package__:
    from ..src.inference import validate_attendance_record
else:
    from src.inference import validate_attendance_record
__all__ = ["validate_attendance_record"]
