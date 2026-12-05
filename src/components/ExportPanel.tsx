import { useState } from "react";
import type { Dataset, Estimate } from "../engine/types";
import type { Scenario } from "../engine/url";
import {
  buildExportPayload,
  downloadText,
  toJson,
  toMarkdown,
} from "../engine/export";

interface Props {
  dataset: Dataset;
  estimate: Estimate;
  scenarios: Scenario[];
  shareUrl: string;
}

type Status = { kind: "idle" } | { kind: "ok"; text: string } | { kind: "error"; text: string };

export function ExportPanel({ dataset, estimate, scenarios, shareUrl }: Props) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const payload = () =>
    buildExportPayload({ dataset, estimate, scenarios, shareUrl });

  const copyMarkdown = async () => {
    try {
      const markdown = toMarkdown(payload());
      await navigator.clipboard.writeText(markdown);
      setStatus({ kind: "ok", text: "Markdown をコピーしました。AI のチャットに貼り付けられます。" });
    } catch {
      setStatus({
        kind: "error",
        text: "コピーできませんでした。.md を保存してから開いてください。",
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
      setStatus({ kind: "ok", text: `${format === "md" ? "Markdown" : "JSON"} を保存しました。` });
    } catch {
      setStatus({ kind: "error", text: "保存に失敗しました。" });
    }
  };

  return (
    <section className="report" aria-labelledby="export-heading">
      <header className="report-head">
        <h2 id="export-heading">AI 分析用データ</h2>
        <p className="report-lede">
          条件・推計・内訳・出典をひとまとめに書き出します。外部 AI への送信は行いません。内容を確認してから、
          利用する AI のチャットに貼り付けてください。
        </p>
      </header>

      <div className="export-actions">
        <button type="button" className="button primary" onClick={copyMarkdown}>
          Markdown をコピー
        </button>
        <button type="button" className="ghost-button" onClick={() => download("md")}>
          .md を保存
        </button>
        <button type="button" className="ghost-button" onClick={() => download("json")}>
          .json を保存
        </button>
      </div>

      <p className="note" role="status">
        {status.kind === "ok" ? status.text : null}
        {status.kind === "error" ? status.text : null}
        {status.kind === "idle" ? "コピーしたテキストには、分析用の短い依頼文も含まれます。" : null}
      </p>

      <p className="note">
        書き出した数値は丸める前の計算値を含みます。画面に表示している 100 人単位の値とは、末尾が少し異なることがあります。
        保存した条件セットも一緒に出力されます。
      </p>
    </section>
  );
}
