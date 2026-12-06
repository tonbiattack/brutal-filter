import { useState, type ReactNode } from "react";

interface Props {
  headingId: string;
  title: string;
  defaultOpen?: boolean;
  defaultOpenWide?: boolean;
  children: ReactNode;
}

/**
 * 詳細分析のまとまり。見出しを押すと開閉し、閉じているときは1行に収まる。
 * 主結果（人数・母数・割合）はこの下に置き、詳細は必要な人だけが開く。
 */
export function ReportSection({
  headingId,
  title,
  defaultOpen = false,
  defaultOpenWide = false,
  children,
}: Props) {
  const [open, setOpen] = useState(
    () => defaultOpen || (defaultOpenWide && window.matchMedia("(min-width: 901px)").matches),
  );
  const bodyId = `${headingId}-body`;

  return (
    <section className="report">
      <header className="report-head">
        <h2 id={headingId}>
          <button
            type="button"
            className="report-disclosure"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((value) => !value)}
          >
            <span className="report-title">{title}</span>
            <span className="disclosure-mark" aria-hidden="true">
              {open ? "−" : "＋"}
            </span>
          </button>
        </h2>
      </header>
      <div id={bodyId} className="report-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
