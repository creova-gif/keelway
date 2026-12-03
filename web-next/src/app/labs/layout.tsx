import { LabsHeader } from "@/components/labs/labs-header";
import { LabsFooter } from "@/components/labs/labs-footer";

export default function LabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-labs className="flex flex-1 flex-col">
      <LabsHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <LabsFooter />
    </div>
  );
}
