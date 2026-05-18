from __future__ import annotations

from datetime import date

from pydantic import BaseModel, ConfigDict, Field, SecretStr


class OpenDentalBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="allow")


class OpenDentalCredentials(BaseModel):
    developer_key: SecretStr
    customer_key: SecretStr

    @property
    def authorization_header(self) -> str:
        return (
            "ODFHIR "
            f"{self.developer_key.get_secret_value()}/{self.customer_key.get_secret_value()}"
        )


class PatientSummary(OpenDentalBase):
    pat_num: int = Field(alias="PatNum")
    l_name: str | None = Field(default=None, alias="LName")
    f_name: str | None = Field(default=None, alias="FName")
    birthdate: str | None = Field(default=None, alias="Birthdate")
    email: str | None = Field(default=None, alias="Email")
    wireless_phone: str | None = Field(default=None, alias="WirelessPhone")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class Appointment(OpenDentalBase):
    apt_num: int = Field(alias="AptNum")
    pat_num: int | None = Field(default=None, alias="PatNum")
    prov_num: int | None = Field(default=None, alias="ProvNum")
    prov_hyg: int | None = Field(default=None, alias="ProvHyg")
    op: int | None = Field(default=None, alias="Op")
    apt_status: str | None = Field(default=None, alias="AptStatus")
    apt_date_time: str | None = Field(default=None, alias="AptDateTime")
    pattern: str | None = Field(default=None, alias="Pattern")
    note: str | None = Field(default=None, alias="Note")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")
    appointment_type_num: int | None = Field(default=None, alias="AppointmentTypeNum")


class AppointmentSlot(OpenDentalBase):
    date_time_start: str = Field(alias="DateTimeStart")
    date_time_end: str = Field(alias="DateTimeEnd")
    operatory_num: int | None = Field(default=None, alias="OperatoryNum")
    prov_num: int | None = Field(default=None, alias="ProvNum")
    prov_hyg: int | None = Field(default=None, alias="ProvHyg")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class AppointmentWrite(OpenDentalBase):
    pat_num: int = Field(alias="PatNum")
    apt_date_time: str = Field(alias="AptDateTime")
    pattern: str = Field(alias="Pattern")
    prov_num: int = Field(alias="ProvNum")
    op: int = Field(alias="Op")
    appointment_type_num: int | None = Field(default=None, alias="AppointmentTypeNum")
    note: str | None = Field(default=None, alias="Note")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class ProcedureLog(OpenDentalBase):
    proc_num: int = Field(alias="ProcNum")
    pat_num: int | None = Field(default=None, alias="PatNum")
    apt_num: int | None = Field(default=None, alias="AptNum")
    code_num: int | None = Field(default=None, alias="CodeNum")
    proc_date: str | None = Field(default=None, alias="ProcDate")
    proc_fee: float | None = Field(default=None, alias="ProcFee")
    proc_status: str | None = Field(default=None, alias="ProcStatus")
    prov_num: int | None = Field(default=None, alias="ProvNum")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class ProcedureCode(OpenDentalBase):
    code_num: int = Field(alias="CodeNum")
    proc_code: str = Field(alias="ProcCode")
    descript: str | None = Field(default=None, alias="Descript")
    proc_cat: int | None = Field(default=None, alias="ProcCat")


class Claim(OpenDentalBase):
    claim_num: int = Field(alias="ClaimNum")
    pat_num: int | None = Field(default=None, alias="PatNum")
    claim_status: str | None = Field(default=None, alias="ClaimStatus")
    date_service: str | None = Field(default=None, alias="DateService")
    date_sent: str | None = Field(default=None, alias="DateSent")
    plan_num: int | None = Field(default=None, alias="PlanNum")
    ins_sub_num: int | None = Field(default=None, alias="InsSubNum")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class ClaimWrite(OpenDentalBase):
    pat_num: int = Field(alias="PatNum")
    plan_num: int = Field(alias="PlanNum")
    ins_sub_num: int = Field(alias="InsSubNum")
    date_service: date = Field(alias="DateService")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class ClaimProc(OpenDentalBase):
    claim_proc_num: int = Field(alias="ClaimProcNum")
    claim_num: int | None = Field(default=None, alias="ClaimNum")
    pat_num: int | None = Field(default=None, alias="PatNum")
    proc_num: int | None = Field(default=None, alias="ProcNum")
    ins_pay_amt: float | None = Field(default=None, alias="InsPayAmt")
    status: str | None = Field(default=None, alias="Status")
    date_cp: str | None = Field(default=None, alias="DateCP")


class ClaimProcAdjustment(OpenDentalBase):
    claim_proc_num: int = Field(alias="ClaimProcNum")
    ins_pay_amt: float | None = Field(default=None, alias="InsPayAmt")
    status: str | None = Field(default=None, alias="Status")


class Recall(OpenDentalBase):
    recall_num: int = Field(alias="RecallNum")
    pat_num: int = Field(alias="PatNum")
    recall_type_num: int | None = Field(default=None, alias="RecallTypeNum")
    date_due: str | None = Field(default=None, alias="DateDue")
    date_previous: str | None = Field(default=None, alias="DatePrevious")


class Payment(OpenDentalBase):
    pay_num: int = Field(alias="PayNum")
    pat_num: int | None = Field(default=None, alias="PatNum")
    pay_date: str | None = Field(default=None, alias="PayDate")
    pay_amt: float | None = Field(default=None, alias="PayAmt")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class InsurancePlan(OpenDentalBase):
    plan_num: int = Field(alias="PlanNum")
    carrier_num: int | None = Field(default=None, alias="CarrierNum")
    group_name: str | None = Field(default=None, alias="GroupName")
    group_num: str | None = Field(default=None, alias="GroupNum")


class Carrier(OpenDentalBase):
    carrier_num: int = Field(alias="CarrierNum")
    carrier_name: str | None = Field(default=None, alias="CarrierName")
    elect_id: str | None = Field(default=None, alias="ElectID")


class Provider(OpenDentalBase):
    prov_num: int = Field(alias="ProvNum")
    abbr: str | None = Field(default=None, alias="Abbr")
    f_name: str | None = Field(default=None, alias="FName")
    l_name: str | None = Field(default=None, alias="LName")
    specialty: int | None = Field(default=None, alias="Specialty")


class Operatory(OpenDentalBase):
    operatory_num: int = Field(alias="OperatoryNum")
    op_name: str | None = Field(default=None, alias="OpName")
    clinic_num: int | None = Field(default=None, alias="ClinicNum")


class AppointmentType(OpenDentalBase):
    appointment_type_num: int = Field(alias="AppointmentTypeNum")
    appointment_type_name: str | None = Field(default=None, alias="AppointmentTypeName")
    pattern: str | None = Field(default=None, alias="Pattern")


class FamilyInsurance(OpenDentalBase):
    pat_num: int = Field(alias="PatNum")
    plan_num: int | None = Field(default=None, alias="PlanNum")
    ins_sub_num: int | None = Field(default=None, alias="InsSubNum")
    carrier_name: str | None = Field(default=None, alias="CarrierName")


class Subscription(OpenDentalBase):
    subscription_num: int | None = Field(default=None, alias="SubscriptionNum")
    watch_table: str = Field(alias="WatchTable")
    polling_seconds: int = Field(alias="PollingSeconds")
    endpoint_url: str | None = Field(default=None, alias="EndPointUrl")
    workstation: str | None = Field(default=None, alias="Workstation")


class SubscriptionWrite(OpenDentalBase):
    watch_table: str = Field(alias="WatchTable")
    polling_seconds: int = Field(default=5, alias="PollingSeconds")
    endpoint_url: str = Field(alias="EndPointUrl")
    workstation: str = Field(default="", alias="Workstation")
