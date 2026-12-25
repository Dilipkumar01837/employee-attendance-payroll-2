import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
  AreaChart, Area
} from "recharts";

import {
  Users, UserCheck, CalendarDays, Clock,
  TrendingUp, LayoutDashboard, FileText,
  MessageSquare, Sparkles, Bell
} from "lucide-react";

import Chatbot from "./Chatbot";
import ReportGenerator from "./ReportGenerator";
import ContentGenerator from "./ContentGenerator";
import "./App.css";

const API_URL = "http://127.0.0.1:8000";
const COLORS = ["#16a085", "#f0a43c", "#e76f72"];

interface AnalyticsData {
  total_employees: number;
  present_employees: number;
  absent_employees: number;
  on_leave: number;
  attendance_percentage: number | null;
  department_distribution: Record<string, number>;
  leave_distribution: Record<string, number>;
}

const attendance = [
  { day: "Mon", present: 92 },
  { day: "Tue", present: 95 },
  { day: "Wed", present: 89 },
  { day: "Thu", present: 96 },
  { day: "Fri", present: 93 },
  { day: "Sat", present: 85 }
];

function App() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activePage, setActivePage] = useState("Dashboard");

  useEffect(() => {
    async function loadAnalytics() {
      try {
        const response = await fetch(`${API_URL}/api/analytics/summary`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            total_employees: 100,
            present_employees: 85,
            absent_employees: 10,
            on_leave: 5,
            department_distribution: {
              IT: 40,
              HR: 20,
              Finance: 40
            },
            leave_distribution: {
              Casual: 3,
              Sick: 2
            }
          })
        });

        if (!response.ok) {
          throw new Error("Analytics unavailable");
        }

        const result: AnalyticsData = await response.json();
        setAnalytics(result);
      } catch {
        setError("Unable to connect to analytics server.");
      } finally {
        setLoading(false);
      }
    }

    loadAnalytics();
  }, []);

  const departments = analytics
    ? Object.entries(analytics.department_distribution).map(
        ([name, employees]) => ({ name, employees })
      )
    : [];

  const leaveData = analytics
    ? Object.entries(analytics.leave_distribution).map(
        ([name, value]) => ({ name, value })
      )
    : [];

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2 className="brand">WorkForce<span>AI</span></h2>
        <p className="nav-heading">WORKSPACE</p>

        <div
          className={`nav-item ${activePage === "Dashboard" ? "active" : ""}`}
          onClick={() => setActivePage("Dashboard")}
        >
          <LayoutDashboard size={19} /> Dashboard
        </div>

        <div
          className={`nav-item ${activePage === "Employees" ? "active" : ""}`}
          onClick={() => setActivePage("Employees")}
        >
          <Users size={19} /> Employees
        </div>

        <div
          className={`nav-item ${activePage === "Attendance" ? "active" : ""}`}
          onClick={() => setActivePage("Attendance")}
        >
          <CalendarDays size={19} /> Attendance
        </div>

        <div
          className={`nav-item ${activePage === "Reports" ? "active" : ""}`}
          onClick={() => setActivePage("Reports")}
        >
          <FileText size={19} /> Reports
        </div>

        <div
          className={`nav-item ${activePage === "AI Assistant" ? "active" : ""}`}
          onClick={() => setActivePage("AI Assistant")}
        >
          <MessageSquare size={19} /> AI Assistant
        </div>

        <div
          className={`nav-item ${activePage === "Content Generator" ? "active" : ""}`}
          onClick={() => setActivePage("Content Generator")}
        >
          <Sparkles size={19} /> Content Generator
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>{activePage === "Dashboard" ? "HR Analytics Dashboard" : activePage}</h1>
            <p>Workforce overview and organizational insights</p>
          </div>
          <div className="profile">
            <Bell size={20} />
            <span>HR Administrator</span>
          </div>
        </header>

        {activePage === "AI Assistant" ? (
          <Chatbot />
        ) : activePage === "Reports" ? (
          <ReportGenerator />
        ) : activePage === "Content Generator" ? (
          <ContentGenerator />
        ) : activePage === "Dashboard" ? (
          <>
            <div className="welcome">
              <div>
                <h2>Workforce Overview</h2>
                <p>Monitor workforce performance and attendance.</p>
              </div>
              <span className="sample-tag">DEMO DATA</span>
            </div>

            {loading && <p>Loading analytics...</p>}
            {error && <p>{error}</p>}

            {analytics && (
              <>
                <section className="metrics">
                  <Metric title="Total Employees" value={String(analytics.total_employees)}
                    icon={<Users />} change="Backend analytics" />
                  <Metric title="Present Today" value={String(analytics.present_employees)}
                    icon={<UserCheck />} change="Backend analytics" />
                  <Metric title="On Leave" value={String(analytics.on_leave)}
                    icon={<CalendarDays />} change="Backend analytics" />
                  <Metric title="Attendance Rate"
                    value={analytics.attendance_percentage !== null
                      ? `${analytics.attendance_percentage}%` : "Unavailable"}
                    icon={<Clock />} change="Backend calculation" />
                </section>

                <section className="charts-grid">
                  <div className="chart-card">
                    <h3>Weekly Attendance</h3>
                    <p>Illustrative attendance trend</p>
                    <ResponsiveContainer width="100%" height={270}>
                      <AreaChart data={attendance}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="day" />
                        <YAxis domain={[0, 100]} />
                        <Tooltip />
                        <Area type="monotone" dataKey="present"
                          stroke="#159b83" fill="#159b83"
                          fillOpacity={0.15} strokeWidth={3} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="chart-card">
                    <h3>Leave Overview</h3>
                    <p>Backend-provided leave distribution</p>
                    <ResponsiveContainer width="100%" height={270}>
                      <PieChart>
                        <Pie data={leaveData} dataKey="value"
                          nameKey="name" cx="50%" cy="50%"
                          outerRadius={90} innerRadius={55}>
                          {leaveData.map((entry, index) => (
                            <Cell key={entry.name}
                              fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="chart-card department-card">
                  <h3>Department Distribution</h3>
                  <p>Backend-provided employee distribution</p>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={departments} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" />
                      <YAxis dataKey="name" type="category" width={100} />
                      <Tooltip />
                      <Bar dataKey="employees" fill="#268caa"
                        radius={[0, 6, 6, 0]} barSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </section>
              </>
            )}
          </>
        ) : (
          <section className="chart-card">
            <h2>{activePage}</h2>
            <p>This section will be integrated with the HR backend.</p>
          </section>
        )}

        <footer>
          <Sparkles size={16} />
          WorkForce AI · HR Analytics & Generative AI
        </footer>
      </main>
    </div>
  );
}

function Metric({
  title, value, icon, change
}: {
  title: string;
  value: string;
  icon: ReactNode;
  change: string;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <h2>{value}</h2>
      <p><TrendingUp size={14} /> {change}</p>
    </div>
  );
}

export default App;