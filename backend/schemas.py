from datetime import date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
class Login(Strict):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=128)
class Employee(Strict):
    name: str = Field(min_length=2,max_length=60)
    email: str = Field(min_length=3,max_length=160,pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    title: str = Field(min_length=2,max_length=80)
    dept: str = Field(min_length=2,max_length=60)
    joined: date
class EmployeePatch(Employee):
    active: bool
class RequestCreate(Strict):
    kind: Literal["Casual","Sick","Earned","Correction"]
    from_: date = Field(alias="from")
    to: date
    reason: str = Field(min_length=4,max_length=300)
    start: str | None = Field(default=None,pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    end: str | None = Field(default=None,pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
class Decision(Strict):
    status: Literal["Approved","Rejected","Cancelled"]
class PayrollCreate(Strict):
    person: str = Field(min_length=1,max_length=100)
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    basic: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    housing: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    allowance: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    pension: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    tax: Decimal = Field(ge=0,le=100000000,decimal_places=2)
class Review(Strict):
    status: Literal["Reviewed","Approved"]
class Question(Strict):
    question: str = Field(min_length=1,max_length=2000)
class Draft(Strict):
    content_type: str = Field(min_length=1,max_length=100)
    instructions: str = Field(min_length=1,max_length=2000)
class Forecast(Strict):
    dept: str = Field(min_length=2,max_length=60)
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
class Record(Strict):
    record_id: str = Field(min_length=1,max_length=128)

class Salary(Strict):
    basic: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    housing: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    allowance: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    pension: Decimal = Field(ge=0,le=100000000,decimal_places=2)
    tax: Decimal = Field(ge=0,le=100000000,decimal_places=2)
class Department(Strict):
    name: str = Field(min_length=2,max_length=60,pattern=r"^[A-Za-z][A-Za-z &-]+$")
    description: str = Field(default="",max_length=300)
class DepartmentPatch(Strict):
    description: str = Field(max_length=300)
    active: bool
class Account(Strict):
    password: str = Field(min_length=12,max_length=128)
