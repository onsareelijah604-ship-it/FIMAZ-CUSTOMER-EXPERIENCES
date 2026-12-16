import ReviewPage from "./ReviewPage.jsx";
import CustomerPage from "./CustomerPage.jsx";
import { useEffect, useState } from "react";
import { checkBackend } from "./api.js";
import {
  LayoutDashboard, CreditCard, Star, MessageSquare,
  Users, Settings, Bell, Search, ArrowUpRight,
  CheckCircle2, Clock3, Smartphone, Send,
  Menu, X, ChevronRight
} from "lucide-react";
import "./App.css";

const transactions = [
  { name: "Customer 001", phone: "0712 *** 456", amount: "KSh 500", time: "Today, 10:42 AM", status: "Confirmed" },
  { name: "Customer 002", phone: "0722 *** 821", amount: "KSh 300", time: "Today, 10:18 AM", status: "Confirmed" },
  { name: "Customer 003", phone: "0791 *** 235", amount: "KSh 250", time: "Today, 09:56 AM", status: "Confirmed" },
  { name: "Customer 004", phone: "0701 *** 639", amount: "KSh 1,000", time: "Yesterday", status: "Confirmed" },
];

const feedback = [
  { name: "Customer 001", service: "Haircut", rating: 5, comment: "Excellent service. Very professional!" },
  { name: "Customer 002", service: "Beauty service", rating: 4, comment: "Great experience. I will definitely return." },
  { name: "Customer 003", service: "Cosmetics", rating: 5, comment: "Good products and friendly service." },
];

export default function App() {
  const [active, setActive] = useState("Overview");
  const [mobileMenu, setMobileMenu] = useState(false);

const [smsPhone, setSmsPhone] = useState("");
const [smsLoading, setSmsLoading] = useState(false);
const [smsStatus, setSmsStatus] = useState("");
const [backendStatus, setBackendStatus] = useState("Checking backend...");

useEffect(() => {
  let mounted = true;

  checkBackend()
    .then((data) => {
      if (mounted) {
        setBackendStatus(data.ok ? "Backend connected" : "Unexpected response");
      }
    })
    .catch(() => {
      if (mounted) setBackendStatus("Backend offline");
    });

  return () => {
    mounted = false;
  };
}, []);

const navItems = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Payments", icon: CreditCard },
  { name: "Customers", icon: Users },
  { name: "Reviews", icon: Star },
  { name: "SMS History", icon: MessageSquare },
  { name: "Settings", icon: Settings },
];

if (window.location.pathname.startsWith("/review")) {
  return <ReviewPage />;
}
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">F</div>
          <div>
            <h2>FIMAZ</h2>
            <span>KINYOZI AND COSMETICS</span>
          </div>
          <button className="close-menu" onClick={() => setMobileMenu(false)}>
            <X size={20}/>
          </button>
        </div>

        <div className="menu-label">MAIN MENU</div>

        <nav>
          {navItems.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-item ${active === name ? "active" : ""}`}
              onClick={() => {
                setActive(name);
                setMobileMenu(false);
              }}
            >
              <Icon size={19}/>
              <span>{name}</span>
              {active === name && <ChevronRight size={16}/>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="shop-status">
            <span className="status-dot"/>
            <div>
              <strong>System status</strong>
              <small>{backendStatus}</small>
            </div>
          </div>
          <p>FIMAZ CUSTOMER EXPERIENCE</p>
          <small>Version 1.0.0</small>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileMenu(true)}>
            <Menu/>
          </button>

          <div className="breadcrumb">
            <span>FIMAZ</span>
            <ChevronRight size={15}/>
            <strong>{active}</strong>
          </div>

          <div className="top-actions">
            <div className="demo-tag">DEMO MODE</div>
            <button className="icon-button" aria-label="Notifications">
              <Bell size={19}/>
            </button>
            <div className="avatar">F</div>
          </div>
        </header>

        <section className="page-content">
          <div className="welcome-row">
            <div>
              <p className="eyebrow">BUSINESS MANAGEMENT</p>
              <h1>{active === "Overview" ? "Welcome to FIMAZ." : active}</h1>
              <p className="subtitle">
                {active === "Overview"
                  ? "Monitor your payments, customers and service experience."
                  : `Manage your FIMAZ ${active.toLowerCase()} activity.`}
              </p>
            </div>
            <div className="date-label">DECEMBER 2026</div>
          </div>

          {active === "Overview" ? (
            <>
              <div className="stats-grid">
                <Stat icon={CreditCard} label="Total payments" value="KSh 24,850" change="+12.8%" />
                <Stat icon={Users} label="Customers served" value="86" change="+8.4%" />
                <Stat icon={Star} label="Average rating" value="4.8 / 5" change="+0.3" />
                <Stat icon={MessageSquare} label="SMS sent" value="74" change="+16.2%" />
              </div>

              <div className="content-grid">
                <section className="panel transactions-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Recent payments</h3>
                      <p>Your latest customer transactions</p>
                    </div>
                    <button className="text-button" onClick={() => setActive("Payments")}>
                      View all <ArrowUpRight size={15}/>
                    </button>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>CUSTOMER</th>
                          <th>AMOUNT</th>
                          <th>TIME</th>
                          <th>STATUS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((item, i) => (
                          <tr key={i}>
                            <td>
                              <strong>{item.name}</strong>
                              <small>{item.phone}</small>
                            </td>
                            <td className="amount">{item.amount}</td>
                            <td className="time">{item.time}</td>
                            <td>
                              <span className="confirmed">
                                <CheckCircle2 size={13}/> {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="panel sms-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>SMS activity</h3>
                      <p>Customer appreciation messages</p>
                    </div>
                    <MessageSquare size={20} className="gold-icon"/>
                  </div>

                  <div className="sms-total">
                    <span>Messages sent</span>
                    <strong>74</strong>
                    <small><span className="status-dot"/> Delivery activity is demo data</small>
                  </div>

                  <div className="sms-progress">
                    <div><span>Delivery rate</span><strong>96%</strong></div>
                    <div className="progress-track"><div/></div>
                  </div>

                  <div className="sms-note">
                    <Smartphone size={19}/>
                    <p>Customers receive a review link after their payment is successfully confirmed.</p>
                  </div>
                </section>
              </div>

              <section className="panel reviews-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Recent customer feedback</h3>
                    <p>What customers are saying about FIMAZ</p>
                  </div>
                  <button className="text-button" onClick={() => setActive("Reviews")}>
                    All reviews <ArrowUpRight size={15}/>
                  </button>
                </div>

                <div className="feedback-grid">
                  {feedback.map((item, i) => (
                    <div className="feedback-card" key={i}>
                      <div className="feedback-top">
                        <div className="customer-avatar">{item.name.slice(-1)}</div>
                        <div>
                          <strong>{item.name}</strong>
                          <small>{item.service}</small>
                        </div>
                      </div>
                      <div className="stars">
                        {"★".repeat(item.rating)}
                        <span>{"★".repeat(5 - item.rating)}</span>
                      </div>
                      <p>"{item.comment}"</p>
                    </div>
                  ))}
                </div>
              </section>

              <div className="footer-note">
                <Clock3 size={15}/>
                Demonstration dashboard · Real payments and customer records are not connected yet.
              </div>
              </>
          ) : active === "Customers" ? (
            <CustomerPage />
          ) : (
            <section className="panel placeholder-panel">
                        <div className="placeholder-icon">
                {active === "Payments" && <CreditCard/>}
                {active === "Customers" && <Users/>}
                {active === "Reviews" && <Star/>}
                {active === "SMS History" && <Send/>}
                {active === "Settings" && <Settings/>}
              </div>
              <h2>{active}</h2>
              <p>This section will be connected during the next development phases.</p>
              <button className="gold-button" onClick={() => setActive("Overview")}>
                Return to overview
              </button>
            </section>
          )}
        </section>
      </main>
    </div>
  );
}

function Stat({ icon: Icon, label, value, change }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className="stat-icon"><Icon size={19}/></div>
      </div>
      <h2>{value}</h2>
      <div className="stat-bottom">
        <span className="positive">{change} <ArrowUpRight size={13}/></span>
        <span>vs previous period</span>
      </div>
    </div>
  );
}