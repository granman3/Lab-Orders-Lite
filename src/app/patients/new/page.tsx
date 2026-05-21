import { PageHeader } from "@/components/page-header";
import { PatientForm } from "../patient-form";
import { createPatientAction } from "../actions";

export default function NewPatientPage() {
  return (
    <div>
      <PageHeader title="New patient" description="Create a patient record." />
      <PatientForm
        submitLabel="Create patient"
        action={createPatientAction}
        redirectOnSuccessTo="/patients/:id"
      />
    </div>
  );
}
