import Link from "next/link";
import { FlaskConical, Plus } from "lucide-react";
import { listLabTests } from "@/data/tests";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { formatCents } from "@/lib/format";
import { ToggleActiveButton } from "./toggle-active";

export const dynamic = "force-dynamic";

export default async function TestsPage() {
  const tests = await listLabTests();

  return (
    <div>
      <PageHeader
        title="Test Catalog"
        description="Lab tests available for order. Disabled tests stay in history but are hidden from new orders."
        actions={
          <Button asChild>
            <Link href="/tests/new"><Plus className="h-4 w-4" />New test</Link>
          </Button>
        }
      />

      {tests.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-5 w-5" />}
          title="No tests in the catalog yet"
          description="Add a test so it can be added to orders."
          action={<Button asChild><Link href="/tests/new">Add test</Link></Button>}
        />
      ) : (
        <div className="rounded-lg border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Turnaround</TableHead>
                <TableHead className="w-24">Status</TableHead>
                <TableHead className="w-24 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {tests.map((t) => (
                <TableRow key={t.id} className={t.active ? "" : "opacity-60"}>
                  <TableCell className="font-mono text-xs">{t.code}</TableCell>
                  <TableCell className="font-medium">{t.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCents(t.priceCents)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.turnaroundDays} day{t.turnaroundDays === 1 ? "" : "s"}
                  </TableCell>
                  <TableCell>
                    {t.active ? (
                      <Badge variant="completed">Active</Badge>
                    ) : (
                      <Badge variant="outline">Disabled</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <ToggleActiveButton id={t.id} active={t.active} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
