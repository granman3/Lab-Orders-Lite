import { PageHeader } from "@/components/page-header";
import { TestForm } from "../test-form";
import { createLabTestAction } from "../actions";

export default function NewTestPage() {
  return (
    <div>
      <PageHeader
        title="New lab test"
        description="Add a test to the catalog. Codes must be unique; prices are stored as integer cents."
      />
      <TestForm action={createLabTestAction} />
    </div>
  );
}
