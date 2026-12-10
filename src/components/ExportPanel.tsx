import { useState } from "react";
import type { Dataset, Estimate } from "../engine/types";
import type { Scenario } from "../engine/url";
import {
  buildExportPayload,
  downloadText,
  toJson,
  toMarkdown,
} from "../engine/export";
import { useI18n } from "../i18n";
import { ReportSection } from "./ReportSection";

interface Props {
  dataset: Dataset;
  estimate: Estimate;
  scenarios: Scenario[];
  shareUrl: string;
}

type Status = { kind: "idle" } | { kind: "ok"; text: string } | { kind: "error"; text: string };

export function ExportPanel({ dataset, estimate, scenarios, shareUrl }: Props) {
  const { lang, tr } = useI18n();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const payload = () =>
    buildExportPayload({ dataset, estimate, scenarios, shareUrl });

  const copyMarkdown = async () => {
    try {
      const markdown = toMarkdown(payload());
      await navigator.clipboard.writeText(markdown);
      setStatus({
        kind: "ok",
        text:
          lang === "en"
            ? "Markdown copied. You can paste it into an AI chat."
            : "Markdown をコピーしました。AI のチャットに貼り付けられます。",
      });
    } catch {
      setStatus({
        kind: "error",
        text:
          lang === "en"
            ? "Could not copy. Download the .md file and open it instead."
            : "コピーできませんでした。.md を保存してから開いてください。",
      });
    }
  };

  const download = (format: "md" | "json") => {
    try {
      const data = payload();
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      if (format === "md") {
        downloadText(`brutal-filter-${stamp}.md`, toMarkdown(data), "text/markdown");
      } else {
        downloadText(`brutal-filter-${stamp}.json`, toJson(data), "application/json");
      }
      setStatus({
        kind: "ok",
        text: lang === "en" ? `${format === "md" ? "Markdown" : "JSON"} saved.` : `${format === "md" ? "Markdown" : "JSON"} を保存しました。`,
      });
    } catch {
      setStatus({
        kind: "error",
        text: lang === "en" ? "Could not save the file." : "保存に失敗しました。",
      });
    }
  };

  return (
    <ReportSection headingId="export-heading" title={tr("AI 分析用データ")}>
        <p className="report-lede">
          {lang === "en"
            ? "Exports the filters, estimate, breakdown and sources in one file. Nothing is sent to an external AI; review the text and paste it into the AI you use."
            : "条件・推計・内訳・出典をひとまとめに書き出します。外部 AI への送信は行いません。内容を確認してから、利用する AI のチャットに貼り付けてください。"}
        </p>

      <div className="export-actions">
        <button type="button" className="button primary" onClick={copyMarkdown}>
          {tr("Markdown をコピー")}
        </button>
        <button type="button" className="ghost-button" onClick={() => download("md")}>
          {lang === "en" ? "Save .md" : ".md を保存"}
        </button>
        <button type="button" className="ghost-button" onClick={() => download("json")}>
          {lang === "en" ? "Save .json" : ".json を保存"}
        </button>
      </div>

      <p className="note" role="status">
        {status.kind === "ok" ? status.text : null}
        {status.kind === "error" ? status.text : null}
        {status.kind === "idle"
          ? lang === "en"
            ? "The copied text also includes a short analysis prompt."
            : "コピーしたテキストには、分析用の短い依頼文も含まれます。"
          : null}
      </p>

      <p className="note">
        {lang === "en"
          ? "Exported figures are estimates and keep unrounded values, so the last digits can differ slightly from the 100-person rounding shown on screen. Saved comparison filters are included."
          : "書き出した数値は推計で、丸める前の計算値を含みます。画面に表示している 100 人単位の値とは、末尾が少し異なることがあります。保存した条件セットも一緒に出力されます。"}
      </p>
    </ReportSection>
  );
}
