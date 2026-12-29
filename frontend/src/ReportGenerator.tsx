import { useState } from "react";
import { FileText, Sparkles, Download } from "lucide-react";
import "./ReportGenerator.css";

export default function ReportGenerator() {
  const [report, setReport] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generateReport() {
    setLoading(true);
    setError("");
    setReport("");

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/api/ai/report",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            data: {
              total_employees: 100,
              present_employees: 85,
              absent_employees: 10,
              on_leave: 5,
              attendance_percentage: 85,
              department_distribution: {
                IT: 40,
                HR: 20,
                Finance: 40
              }
            }
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Report generation failed");
      }

      setReport(result.report);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to generate report."
      );
    } finally {
      setLoading(false);
    }
  }

  function downloadReport() {
    const blob = new Blob([report], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "WorkForce_HR_Report.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="report-container">
      <div className="report-heading">
        <FileText size={28} />
        <div>
          <h2>AI HR Report Generator</h2>
          <p>Generate structured workforce analytics reports.</p>
        </div>
      </div>

      <button onClick={generateReport} disabled={loading}>
        <Sparkles size={18} />
        {loading ? "Generating..." : "Generate HR Report"}
      </button>

      {error && <p className="report-error">{error}</p>}

      {report && (
        <div className="report-result">
          <h3>Generated HR Report</h3>
          <pre>{report}</pre>
          <button onClick={downloadReport}>
            <Download size={17} /> Download Report
          </button>
        </div>
      )}
    </div>
  );
}