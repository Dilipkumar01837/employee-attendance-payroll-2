if "." in __package__:
    from ..src.inference import forecast_payroll
else:
    from src.inference import forecast_payroll
__all__ = ["forecast_payroll"]
