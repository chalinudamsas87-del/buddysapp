import { collection, addDoc, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc, arrayUnion, arrayRemove, setDoc, getDoc, getDocs } from "firebase/firestore";
import { auth, db } from "./firebase";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { useState, useEffect, useRef, useCallback } from "react";

// ============================================================
// CONSTANTS
// ============================================================
const generateId = () => Math.random().toString(36).substr(2, 9);
const timeAgo = (ts) => {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

const INTERESTS_LIST = ["Tech", "Music", "Photography", "Travel", "Art", "Design", "Food", "Sports", "Gaming", "Fashion", "Science", "Books"];

const ADMIN_PERMISSIONS_LIST = [
  { id: "delete_posts", label: "Delete Posts", desc: "Can remove any post" },
  { id: "ban_users", label: "Ban Users", desc: "Can suspend user accounts" },
  { id: "view_users", label: "View Users", desc: "Can see all registered users" },
  { id: "manage_stories", label: "Manage Stories", desc: "Can delete stories" },
  { id: "view_analytics", label: "View Analytics", desc: "Can see dashboard stats" },
];

const SUPER_ADMIN_DEFAULTS = {
  id: "admin",
  username: "chalinu_damsas",
  name: "Chalinu Damsas",
  email: "admin@buddys.app",
  avatar: null,
  role: "superadmin",
  bio: "Founder & Main Admin of BUDDYS social 👑",
  savedPosts: [],
  adminPermissions: ADMIN_PERMISSIONS_LIST.map(p => p.id),
  online: true,
  lastSeen: Date.now(),
};

// ============================================================
// SECRET PIN — not displayed anywhere in the UI
// ============================================================
const _sp = ["1", "b", "u", "d", "d", "y", "s", "0", "5"].join("");

// ============================================================
// FILE TO BASE64
// ============================================================
const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

// ============================================================
// ICONS
// ============================================================
const Icon = ({ name, size = 20, className = "" }) => {
  const icons = {
    home: <path d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" /></>,
    bell: <><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" /></>,
    msg: <><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></>,
    user: <><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    heart: <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />,
    heartFill: <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" fill="currentColor" />,
    comment: <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" /></>,
    bookmark: <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />,
    bookmarkFill: <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" fill="currentColor" />,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" /></>,
    logout: <><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>,
    shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
    users: <><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87" /><path d="M16 3.13a4 4 0 010 7.75" /></>,
    trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" /></>,
    edit: <><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" /></>,
    ban: <><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>,
    video: <><polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" /></>,
    send: <><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
    sun: <><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></>,
    moon: <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />,
    close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
    check: <polyline points="20 6 9 17 4 12" />,
    arrow: <><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></>,
    camera: <><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" /><circle cx="12" cy="13" r="4" /></>,
    chart: <><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></>,
    upload: <><polyline points="16 16 12 12 8 16" /><line x1="12" y1="12" x2="12" y2="21" /><path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3" /></>,
    lock: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0110 0v4" /></>,
    key: <><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></>,
    star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
    crown: <><path d="M2 20h20M4 20L2 8l5 4 5-8 5 8 5-4-2 12H4z" /></>,
    eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>,
    clock: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>,
    group: <><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></>,
    userPlus: <><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="8.5" cy="7" r="4" /><line x1="20" y1="8" x2="20" y2="14" /><line x1="23" y1="11" x2="17" y2="11" /></>,
    userMinus: <><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="8.5" cy="7" r="4" /><line x1="23" y1="11" x2="17" y2="11" /></>,
    info: <><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></>,
    smile: <><circle cx="12" cy="12" r="10" /><path d="M8 13s1.5 2 4 2 4-2 4-2" /><line x1="9" y1="9" x2="9.01" y2="9" /><line x1="15" y1="9" x2="15.01" y2="9" /></>,
    sticker: <><path d="M12 2a10 10 0 00-10 10c0 5.52 4.48 10 10 10 1.78 0 3-.48 4.5-1.5l4-4c1.02-1.5 1.5-2.72 1.5-4.5A10 10 0 0012 2z" /><path d="M12 12v.01M8 10v.01M16 10v.01" /></>,
    msgNotif: <><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /><circle cx="18" cy="4" r="3" fill="currentColor" stroke="none" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {icons[name]}
    </svg>
  );
};

// ============================================================
// ROLE TAGS
// ============================================================
const MainAdminTag = () => (
  <span style={{
    display: "inline-flex", alignItems: "center", gap: "3px",
    background: "linear-gradient(135deg, #7c3aed, #a855f7, #d946ef)",
    color: "white", fontSize: "10px", fontWeight: "800", padding: "2px 8px",
    borderRadius: "999px", letterSpacing: "0.05em",
    boxShadow: "0 0 10px rgba(168,85,247,0.5)", textTransform: "uppercase", whiteSpace: "nowrap",
  }}>
    <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M2 20h20M4 20L2 8l5 4 5-8 5 8 5-4-2 12H4z" /></svg>
    Main Admin
  </span>
);

const AdminTag = () => (
  <span style={{
    display: "inline-flex", alignItems: "center", gap: "3px",
    background: "linear-gradient(135deg, #2563eb, #7c3aed)",
    color: "white", fontSize: "10px", fontWeight: "800", padding: "2px 8px",
    borderRadius: "999px", letterSpacing: "0.05em", textTransform: "uppercase", whiteSpace: "nowrap",
  }}>
    <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
    Admin
  </span>
);

const UserRoleTag = ({ user }) => {
  if (!user) return null;
  if (user.id === "admin" || user.role === "superadmin") return <MainAdminTag />;
  if (user.role === "admin") return <AdminTag />;
  return null;
};

// ============================================================
// ONLINE STATUS INDICATOR
// ============================================================
const OnlineStatus = ({ user, size = "sm" }) => {
  if (!user) return null;
  const isOnline = user.online === true;
  const dotSize = size === "lg" ? "w-3.5 h-3.5" : "w-2.5 h-2.5";
  const textClass = size === "lg" ? "text-sm" : "text-xs";
  if (isOnline) {
    return (
      <span className={`flex items-center gap-1 ${textClass} text-emerald-400 font-medium`}>
        <span className={`${dotSize} rounded-full bg-emerald-400 animate-pulse inline-block`} />
        Online
      </span>
    );
  }
  const lastSeenText = user.lastSeen ? `Last seen ${timeAgo(user.lastSeen)}` : "Offline";
  return (
    <span className={`flex items-center gap-1 ${textClass} text-gray-400`}>
      <span className={`${dotSize} rounded-full bg-gray-500 inline-block`} />
      {lastSeenText}
    </span>
  );
};

// ============================================================
// CANNOT BAN SUPERADMIN POPUP
// ============================================================
const CannotBanAdminPopup = ({ onClose }) => (
  <>
    <style>{`
      @keyframes cba-backdrop{from{opacity:0}to{opacity:1}}
      @keyframes cba-card{0%{opacity:0;transform:scale(0.6) translateY(60px) rotate(-3deg)}65%{transform:scale(1.05) translateY(-6px) rotate(1deg)}100%{opacity:1;transform:scale(1) translateY(0) rotate(0)}}
      @keyframes cba-crown-bounce{0%,100%{transform:translateY(0) rotate(-5deg)}50%{transform:translateY(-10px) rotate(5deg)}}
      .cba-backdrop{animation:cba-backdrop 0.3s ease forwards}
      .cba-card{animation:cba-card 0.6s cubic-bezier(0.34,1.56,0.64,1) forwards}
      .cba-crown{animation:cba-crown-bounce 2s ease-in-out infinite}
    `}</style>
    <div className="cba-backdrop fixed inset-0 z-[99999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="cba-card bg-[#0f0f1c] border border-red-500/40 rounded-3xl p-8 max-w-sm w-full text-center relative overflow-hidden">
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at 50% 0%, rgba(239,68,68,0.15) 0%, transparent 70%)", pointerEvents: "none" }} />
        <div className="cba-crown flex justify-center mb-4">
          <div style={{ width: 72, height: 72, borderRadius: "50%", background: "linear-gradient(135deg,#7c3aed,#a855f7,#d946ef)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 30px rgba(168,85,247,0.6)" }}>
            <Icon name="crown" size={32} className="text-white" />
          </div>
        </div>
        <div className="w-14 h-14 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center mx-auto mb-5">
          <Icon name="ban" size={28} className="text-red-400" />
        </div>
        <h2 className="text-xl font-black text-white mb-4">
          You Can't Ban the<br />
          <span style={{ background: "linear-gradient(90deg,#a855f7,#ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Main Admin!</span>
        </h2>
        <p className="text-white/80 text-sm mb-2"><span className="text-violet-400 font-bold">Chalinu Damsas</span> is the <span className="text-fuchsia-400 font-bold">Founder</span> of this app.</p>
        <p className="text-white/60 text-sm mb-4">He created and built this entire platform — nobody has the authority to ban him.</p>
        <p className="text-white/40 text-xs italic mb-6">"He is not giving permission to ban him!" 🛡️</p>
        <button onClick={onClose} className="w-full py-3 rounded-xl font-bold text-white transition-all active:scale-95"
          style={{ background: "linear-gradient(135deg,#7c3aed,#a855f7,#d946ef)", boxShadow: "0 4px 20px rgba(168,85,247,0.4)" }}>
          I Understand 👑
        </button>
      </div>
    </div>
  </>
);

// ============================================================
// TOAST
// ============================================================
const Toast = ({ toasts }) => {
  const typeConfig = {
    success: { bg: "from-emerald-500/95 to-teal-500/95", icon: "check", glow: "shadow-emerald-500/30", bar: "bg-emerald-300/50" },
    error: { bg: "from-rose-500/95 to-red-500/95", icon: "close", glow: "shadow-rose-500/30", bar: "bg-rose-300/50" },
    info: { bg: "from-violet-500/95 to-fuchsia-500/95", icon: "bell", glow: "shadow-violet-500/30", bar: "bg-violet-300/50" },
    warning: { bg: "from-amber-500/95 to-orange-500/95", icon: "star", glow: "shadow-amber-500/30", bar: "bg-amber-300/50" },
    message: { bg: "from-blue-500/95 to-cyan-500/95", icon: "msgNotif", glow: "shadow-blue-500/30", bar: "bg-blue-300/50" },
  };
  return (
    <>
      <style>{`
        @keyframes toast-in{0%{opacity:0;transform:translateX(120%) scale(0.85)}60%{transform:translateX(-8px) scale(1.02)}100%{opacity:1;transform:translateX(0) scale(1)}}
        @keyframes progress-bar{0%{width:100%}100%{width:0%}}
        @keyframes icon-pop{0%{transform:scale(0) rotate(-180deg)}70%{transform:scale(1.2) rotate(10deg)}100%{transform:scale(1) rotate(0deg)}}
        .toast-enter{animation:toast-in 0.5s cubic-bezier(0.34,1.56,0.64,1) forwards}
        .toast-icon{animation:icon-pop 0.4s cubic-bezier(0.34,1.56,0.64,1) 0.1s both}
        .toast-progress{animation:progress-bar 3s linear forwards}
      `}</style>
      <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none" style={{ maxWidth: "360px", width: "calc(100vw - 2rem)" }}>
        {toasts.map(t => {
          const cfg = typeConfig[t.type] || typeConfig.info;
          return (
            <div key={t.id} className={`toast-enter pointer-events-auto relative overflow-hidden rounded-2xl shadow-2xl ${cfg.glow} backdrop-blur-xl`}>
              <div className={`bg-gradient-to-r ${cfg.bg} p-0.5 rounded-2xl`}>
                <div className="bg-[#0f0f1e]/80 rounded-[14px] px-4 py-3 flex items-center gap-3">
                  <div className={`toast-icon w-8 h-8 rounded-xl bg-gradient-to-br ${cfg.bg} flex items-center justify-center flex-shrink-0 shadow-lg`}>
                    <Icon name={cfg.icon} size={15} className="text-white" />
                  </div>
                  <p className="text-white text-sm font-medium leading-snug flex-1">{t.msg}</p>
                </div>
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white/10">
                <div className={`toast-progress h-full ${cfg.bar} rounded-full`} />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};

// ============================================================
// BAN POPUP
// ============================================================
const BanPopup = ({ onClose }) => (
  <>
    <style>{`
      @keyframes ban-backdrop-in{from{opacity:0}to{opacity:1}}
      @keyframes ban-card-in{0%{opacity:0;transform:scale(0.7) translateY(40px)}70%{transform:scale(1.04) translateY(-4px)}100%{opacity:1;transform:scale(1) translateY(0)}}
      .ban-backdrop{animation:ban-backdrop-in 0.3s ease forwards}
      .ban-card{animation:ban-card-in 0.5s cubic-bezier(0.34,1.56,0.64,1) forwards}
    `}</style>
    <div className="ban-backdrop fixed inset-0 z-[99999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ban-card bg-[#13131f] border border-red-500/30 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl shadow-red-500/20">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center mx-auto mb-6">
          <Icon name="ban" size={36} className="text-white" />
        </div>
        <h2 className="text-2xl font-black text-white mb-3">Account Banned</h2>
        <p className="text-white/70 text-sm leading-relaxed mb-6">Your account was banned by the Admin.<br />Please contact the admin to recover your account!</p>
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl px-4 py-3 mb-6">
          <p className="text-red-400 text-xs font-medium">📧 admin@buddys.app</p>
        </div>
        <button onClick={onClose} className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 transition-all active:scale-95">
          I Understand
        </button>
      </div>
    </div>
  </>
);

// ============================================================
// ADMIN PERMISSIONS MODAL
// ============================================================
const AdminPermissionsModal = ({ user, onSave, onClose, darkMode }) => {
  const [perms, setPerms] = useState(user.adminPermissions || []);
  const toggle = (id) => setPerms(prev => prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]);
  return (
    <>
      <style>{`.modal-card{animation:modal-in 0.3s cubic-bezier(0.34,1.2,0.64,1) forwards}@keyframes modal-in{0%{opacity:0;transform:scale(0.9) translateY(20px)}100%{opacity:1;transform:scale(1) translateY(0)}}`}</style>
      <div className="fixed inset-0 z-[9998] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
        <div className={`modal-card ${darkMode ? "bg-[#13131f] border-white/10" : "bg-white border-gray-200"} border rounded-3xl p-6 max-w-md w-full shadow-2xl`}>
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
              <Icon name="key" size={18} className="text-white" />
            </div>
            <div>
              <h3 className="font-black text-lg">Admin Permissions</h3>
              <p className={`text-xs ${darkMode ? "text-white/50" : "text-gray-400"}`}>Set what @{user.username} can do</p>
            </div>
            <button onClick={onClose} className={`ml-auto ${darkMode ? "text-white/40 hover:text-white" : "text-gray-400 hover:text-gray-700"} transition-colors`}>
              <Icon name="close" size={20} />
            </button>
          </div>
          <div className="space-y-2 mb-6">
            {ADMIN_PERMISSIONS_LIST.map(perm => {
              const active = perms.includes(perm.id);
              return (
                <button key={perm.id} onClick={() => toggle(perm.id)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${active ? "border-violet-500/40 bg-violet-500/10" : darkMode ? "border-white/5 bg-white/3 hover:bg-white/5" : "border-gray-100 bg-gray-50 hover:bg-gray-100"}`}>
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${active ? "bg-violet-500 border-violet-500" : darkMode ? "border-white/20" : "border-gray-300"}`}>
                    {active && <Icon name="check" size={12} className="text-white" />}
                  </div>
                  <div>
                    <p className={`text-sm font-semibold ${active ? "text-violet-400" : ""}`}>{perm.label}</p>
                    <p className={`text-xs ${darkMode ? "text-white/40" : "text-gray-400"}`}>{perm.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${darkMode ? "bg-white/5 hover:bg-white/10" : "bg-gray-100 hover:bg-gray-200"} transition-colors`}>Cancel</button>
            <button onClick={() => onSave(user.id, perms)} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all">
              Save Permissions
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

// ============================================================
// AVATAR
// ============================================================
const Avatar = ({ user, size = 40, className = "" }) => (
  <div className={`relative flex-shrink-0 ${className}`} style={{ width: size, height: size }}>
    {user?.avatar ? (
      <img src={user.avatar} alt={user.name} className="w-full h-full rounded-full object-cover" />
    ) : (
      <div className="w-full h-full rounded-full bg-gray-600 flex items-center justify-center">
        <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" />
        </svg>
      </div>
    )}
  </div>
);

// ============================================================
// STORY VIEWERS MODAL
// ============================================================
const StoryViewersModal = ({ story, onClose, getUser, darkMode }) => {
  const viewers = story.viewers || [];
  const mutedText = darkMode ? "text-white/50" : "text-gray-400";
  const cardBg = darkMode ? "bg-[#13131f] border-white/10" : "bg-white border-gray-200";
  return (
    <div className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div className={`${cardBg} border rounded-3xl p-5 w-full max-w-sm max-h-[70vh] flex flex-col`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Icon name="eye" size={18} className="text-violet-400" />
            <h3 className="font-bold">Story Views</h3>
            <span className="text-sm bg-violet-500/20 text-violet-400 px-2 py-0.5 rounded-full font-semibold">{viewers.length}</span>
          </div>
          <button onClick={onClose} className={mutedText}><Icon name="close" size={20} /></button>
        </div>
        <div className="overflow-y-auto flex-1 space-y-2">
          {viewers.length === 0 ? (
            <div className="text-center py-8">
              <Icon name="eye" size={32} className={`${mutedText} mx-auto mb-2`} />
              <p className={`text-sm ${mutedText}`}>No views yet</p>
            </div>
          ) : viewers.map(viewerId => {
            const viewer = getUser(viewerId);
            if (!viewer) return null;
            return (
              <div key={viewerId} className={`flex items-center gap-3 p-3 rounded-xl ${darkMode ? "bg-white/3" : "bg-gray-50"}`}>
                <Avatar user={viewer} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold">{viewer.name}</p>
                    <UserRoleTag user={viewer} />
                  </div>
                  <p className={`text-xs ${mutedText}`}>@{viewer.username}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================
// SECRET PIN SCREEN
// ============================================================
const SecretPinScreen = ({ onSuccess, darkMode }) => {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(false);

  const handleSubmit = () => {
    if (pin === _sp) {
      onSuccess();
    } else {
      setError(true);
      setShake(true);
      setPin("");
      setTimeout(() => setShake(false), 600);
    }
  };

  const bg = darkMode ? "bg-[#0a0a12] text-white" : "bg-gray-100 text-gray-900";
  const cardBg = darkMode ? "bg-[#13131f] border-white/5" : "bg-white border-gray-200";
  const inputBg = darkMode ? "bg-[#1e1e30] border-white/10 text-white placeholder-white/30" : "bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400";
  const mutedText = darkMode ? "text-white/50" : "text-gray-400";

  return (
    <>
      <style>{`
        @keyframes pin-shake{0%,100%{transform:translateX(0)}15%{transform:translateX(-10px)}30%{transform:translateX(10px)}45%{transform:translateX(-8px)}60%{transform:translateX(8px)}75%{transform:translateX(-4px)}90%{transform:translateX(4px)}}
        .pin-shake{animation:pin-shake 0.6s cubic-bezier(0.36,0.07,0.19,0.97)}
        @keyframes pin-fade{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
        .pin-fade{animation:pin-fade 0.5s ease forwards}
      `}</style>
      <div className={`min-h-screen ${bg} flex items-center justify-center p-4 relative overflow-hidden`}>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-fuchsia-600/15 rounded-full blur-3xl" />
        </div>
        <div className="w-full max-w-sm relative z-10 pin-fade">
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center mx-auto mb-4" style={{ boxShadow: "0 0 30px rgba(168,85,247,0.4)" }}>
              <Icon name="lock" size={28} className="text-white" />
            </div>
            <h2 className="text-xl font-black mb-1">Private Access</h2>
            <p className={`text-sm ${mutedText}`}>Enter your access code to continue</p>
          </div>
          <div className={`${cardBg} border rounded-3xl p-6`}>
            <div className={`${shake ? "pin-shake" : ""} mb-4`}>
              <input
                className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none text-center tracking-[0.3em] font-bold text-lg transition-colors ${error ? "border-red-500/60 focus:border-red-500" : "focus:border-violet-500"}`}
                type="password"
                placeholder="• • • • • • • •"
                value={pin}
                onChange={e => { setPin(e.target.value); setError(false); }}
                onKeyDown={e => e.key === "Enter" && handleSubmit()}
                autoFocus
              />
              {error && (
                <p className="text-red-400 text-xs text-center mt-2 font-medium">
                  ❌ Incorrect code. Access denied.
                </p>
              )}
            </div>
            <button
              onClick={handleSubmit}
              className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all active:scale-95"
            >
              Verify Access
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

// ============================================================
// MAIN APP
// ============================================================
export default function App() {
  const [users, setUsers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [firestoreMessages, setFirestoreMessages] = useState([]);
  const [groups, setGroups] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [darkMode, setDarkMode] = useState(true);
  const [view, setView] = useState("login");
  const [pinVerified, setPinVerified] = useState(false);
  const [pendingView, setPendingView] = useState(null);
  const [page, setPage] = useState("home");
  const [toasts, setToasts] = useState([]);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [onboardingData, setOnboardingData] = useState({ username: "", bio: "", interests: [] });
  const [activeChat, setActiveChat] = useState(null);
  const [activeGroup, setActiveGroup] = useState(null);
  const [viewingStory, setViewingStory] = useState(null);
  const [viewingProfile, setViewingProfile] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [newPost, setNewPost] = useState({ text: "", mediaFile: null, mediaPreview: null, mediaType: null });
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [adminView, setAdminView] = useState("dashboard");
  const [authData, setAuthData] = useState({ email: "", password: "", name: "" });
  const [showBanPopup, setShowBanPopup] = useState(false);
  const [permissionsModal, setPermissionsModal] = useState(null);
  const [banPopupDismissed, setBanPopupDismissed] = useState(false);
  const [showCannotBanAdmin, setShowCannotBanAdmin] = useState(false);
  const [platformSettings, setPlatformSettings] = useState({ allow_registrations: true, enable_stories: true, enable_messages: true });
  const [adminEditMode, setAdminEditMode] = useState(false);
  const [adminEditData, setAdminEditData] = useState({ name: "Chalinu Damsas", username: "chalinu_damsas", bio: "Founder & Main Admin of BUDDYS social 👑" });
  const [adminNewPost, setAdminNewPost] = useState({ text: "", mediaFile: null, mediaPreview: null, mediaType: null });
  const [adminShowAddStory, setAdminShowAddStory] = useState(false);
  const [adminStoryPreview, setAdminStoryPreview] = useState(null);
  const [adminStoryText, setAdminStoryText] = useState("");
  const [storyViewersModal, setStoryViewersModal] = useState(null);
  const [superAdminProfile, setSuperAdminProfile] = useState({ ...SUPER_ADMIN_DEFAULTS });
  // Groups state
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupCreateData, setGroupCreateData] = useState({ name: "", image: null, members: [] });
  const [groupPage, setGroupPage] = useState("list"); // list | chat | info
  // Message notification: track last seen message counts per chat
  const prevMsgCountRef = useRef({});

  // ---- PRESENCE ----
  const markUserOnline = useCallback(async (userId) => {
    if (!userId || userId === "admin") return;
    try { await updateDoc(doc(db, "users", userId), { online: true, lastSeen: Date.now() }); } catch {}
  }, []);

  const markUserOffline = useCallback(async (userId) => {
    if (!userId || userId === "admin") return;
    try { await updateDoc(doc(db, "users", userId), { online: false, lastSeen: Date.now() }); } catch {}
  }, []);

  useEffect(() => {
    if (!currentUser || currentUser.id === "admin") return;
    const handleUnload = () => { markUserOffline(currentUser.id); };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [currentUser, markUserOffline]);

  // ---- LOAD ADMIN PROFILE ----
  useEffect(() => {
    const adminDocRef = doc(db, "admin_profile", "main");
    const unsub = onSnapshot(adminDocRef, (snap) => {
      if (snap.exists()) {
        const data = { ...SUPER_ADMIN_DEFAULTS, ...snap.data(), id: "admin" };
        setSuperAdminProfile(data);
        setCurrentUser(prev => { if (prev?.id === "admin") return { ...prev, ...data }; return prev; });
      }
    });
    return unsub;
  }, []);

  // ---- LOAD STORIES ----
  useEffect(() => {
    const q = query(collection(db, "stories"), orderBy("ts", "desc"));
    const unsub = onSnapshot(q, snap => { setStories(snap.docs.map(d => ({ id: d.id, ...d.data() }))); });
    return unsub;
  }, []);

  // ---- LOAD MESSAGES ----
  useEffect(() => {
    const q = query(collection(db, "messages"), orderBy("ts", "asc"));
    const unsub = onSnapshot(q, snap => {
      const newMsgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setFirestoreMessages(prev => {
        // Detect new incoming messages for notification
        if (currentUser) {
          const incomingNew = newMsgs.filter(m =>
            m.recipientId === currentUser.id &&
            !m.read &&
            !prev.find(p => p.id === m.id)
          );
          if (incomingNew.length > 0) {
            // will trigger in the notification effect below
          }
        }
        return newMsgs;
      });
    });
    return unsub;
  }, [currentUser?.id]); // eslint-disable-line

  // ---- MESSAGE NOTIFICATION EFFECT ----
  const addToast = useCallback((msg, type = "info") => {
    const id = generateId();
    setToasts(t => [...t, { id, msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200);
  }, []);

  const getUser = useCallback((id) => {
    if (!id) return null;
    if (id === "admin") return superAdminProfile;
    return users.find(u => u.id === id) || null;
  }, [users, superAdminProfile]);

  useEffect(() => {
    if (!currentUser) return;
    const myMsgs = firestoreMessages.filter(m => m.recipientId === currentUser.id && !m.read);
    myMsgs.forEach(m => {
      const key = m.id;
      if (!prevMsgCountRef.current[key]) {
        prevMsgCountRef.current[key] = true;
        const sender = getUser(m.senderId);
        const senderName = sender?.name || "Someone";
        addToast(`💬 New message from ${senderName}`, "message");
      }
    });
  }, [firestoreMessages, currentUser, getUser, addToast]);

  // ---- LOAD POSTS ----
  useEffect(() => {
    const q = query(collection(db, "posts"), orderBy("ts", "desc"));
    const unsub = onSnapshot(q, snap => { setPosts(snap.docs.map(d => ({ id: d.id, ...d.data() }))); });
    return unsub;
  }, []);

  // ---- LOAD USERS ----
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "users"), snap => {
      const firestoreUsers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setUsers(firestoreUsers);
      if (currentUser && currentUser.id !== "admin") {
        const updated = firestoreUsers.find(u => u.id === currentUser.id);
        if (updated) setCurrentUser(prev => ({ ...prev, ...updated }));
      }
    });
    return unsub;
  }, [currentUser?.id]); // eslint-disable-line

  // ---- LOAD GROUPS ----
  useEffect(() => {
    const q = query(collection(db, "groups"), orderBy("ts", "desc"));
    const unsub = onSnapshot(q, snap => { setGroups(snap.docs.map(d => ({ id: d.id, ...d.data() }))); });
    return unsub;
  }, []);

  const getChatMessages = useCallback((uid1, uid2) => {
    const key = [uid1, uid2].sort().join("-");
    return firestoreMessages.filter(m => m.chatKey === key);
  }, [firestoreMessages]);

  const totalUnreadMessages = useCallback(() => {
    if (!currentUser) return 0;
    return firestoreMessages.filter(m => m.recipientId === currentUser.id && !m.read).length;
  }, [firestoreMessages, currentUser]);

  // ---- AUTH ----
  const handleLogin = async () => {
    if (authData.email === "admin@buddys.app" && authData.password === "admin123") {
      const adminDocRef = doc(db, "admin_profile", "main");
      const snap = await getDoc(adminDocRef);
      let adminData = { ...SUPER_ADMIN_DEFAULTS };
      if (snap.exists()) adminData = { ...adminData, ...snap.data(), id: "admin" };
      setCurrentUser(adminData);
      setSuperAdminProfile(adminData);
      setAdminEditData({ name: adminData.name, username: adminData.username, bio: adminData.bio });
      setPendingView("admin");
      setPinVerified(false);
      return;
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, authData.email, authData.password);
      const snap = await getDoc(doc(db, "users", cred.user.uid));
      if (!snap.exists()) { addToast("User data not found", "error"); return; }
      const user = { id: cred.user.uid, ...snap.data() };
      if (user.banned) {
        setCurrentUser(user);
        setShowBanPopup(true);
        setBanPopupDismissed(false);
        await signOut(auth);
        return;
      }
      await markUserOnline(cred.user.uid);
      setCurrentUser({ ...user, online: true });
      setPendingView("app");
      setPinVerified(false);
    } catch {
      addToast("Wrong email or password", "error");
    }
  };

  const handleSignup = async () => {
    if (!authData.name.trim() || !authData.email.trim() || !authData.password.trim()) {
      addToast("Please fill all fields", "error"); return;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, authData.email, authData.password);
      const newUser = {
        id: cred.user.uid, name: authData.name, email: authData.email,
        username: authData.name.toLowerCase().replace(/\s+/g, "_") + "_" + generateId().slice(0, 4),
        avatar: null, bio: "", interests: [], role: "user", banned: false, savedPosts: [],
        adminPermissions: [], online: true, lastSeen: Date.now(),
      };
      await setDoc(doc(db, "users", cred.user.uid), newUser);
      setCurrentUser(newUser);
      setPendingView("onboarding");
      setPinVerified(false);
    } catch (err) {
      addToast(err.message || "Signup failed, try again", "error");
    }
  };

  const handlePinSuccess = () => {
    setPinVerified(true);
    if (pendingView) {
      setView(pendingView);
      setPendingView(null);
      if (pendingView === "admin") addToast("Welcome back, Chalinu! 👑", "success");
      else if (pendingView === "app") addToast(`Welcome back, ${currentUser?.name}! 🎉`, "success");
      else if (pendingView === "onboarding") addToast("Account created! ✨", "success");
    }
  };

  const handleLogout = async () => {
    if (currentUser && currentUser.id !== "admin") { await markUserOffline(currentUser.id); }
    try { await signOut(auth); } catch {}
    setCurrentUser(null);
    setView("login");
    setPinVerified(false);
    setPendingView(null);
    setAuthData({ email: "", password: "", name: "" });
    setPage("home");
    setBanPopupDismissed(false);
    setActiveChat(null);
    setActiveGroup(null);
    prevMsgCountRef.current = {};
  };

  // ---- ONBOARDING ----
  const completeOnboarding = async () => {
    const updates = { username: onboardingData.username || currentUser.username, bio: onboardingData.bio, interests: onboardingData.interests };
    try { await updateDoc(doc(db, "users", currentUser.id), updates); } catch {}
    setCurrentUser(u => ({ ...u, ...updates }));
    setView("app");
    addToast("Profile setup complete! 🚀", "success");
  };

  // ---- POSTS ----
  const createPost = async () => {
    if (!newPost.text && !newPost.mediaPreview) { addToast("Add text or media", "error"); return; }
    if (currentUser?.banned) { addToast("Your account is banned", "error"); return; }
    try {
      await addDoc(collection(db, "posts"), {
        authorId: currentUser.id, text: newPost.text,
        image: newPost.mediaType === "image" ? newPost.mediaPreview : null,
        video: newPost.mediaType === "video" ? newPost.mediaPreview : null,
        likes: [], comments: [], ts: Date.now()
      });
      setNewPost({ text: "", mediaFile: null, mediaPreview: null, mediaType: null });
      setShowCreatePost(false);
      addToast("Post shared! 📢", "success");
    } catch { addToast("Failed to post", "error"); }
  };

  const deletePost = async (postId) => {
    try { await deleteDoc(doc(db, "posts", postId)); addToast("Post deleted", "success"); }
    catch { addToast("Failed to delete", "error"); }
  };

  const likePost = async (postId) => {
    if (currentUser?.banned) return;
    const post = posts.find(p => p.id === postId);
    if (!post) return;
    const isLiked = post.likes.includes(currentUser.id);
    try { await updateDoc(doc(db, "posts", postId), { likes: isLiked ? arrayRemove(currentUser.id) : arrayUnion(currentUser.id) }); }
    catch { addToast("Failed to like", "error"); }
  };

  const addComment = async (postId, text) => {
    if (!text.trim() || currentUser?.banned) return;
    const comment = { id: generateId(), authorId: currentUser.id, text, likes: [], ts: Date.now() };
    try { await updateDoc(doc(db, "posts", postId), { comments: arrayUnion(comment) }); }
    catch { addToast("Failed to comment", "error"); }
  };

  const savePost = (postId) => {
    setCurrentUser(u => ({
      ...u,
      savedPosts: u.savedPosts?.includes(postId) ? u.savedPosts.filter(id => id !== postId) : [...(u.savedPosts || []), postId],
    }));
    addToast(currentUser.savedPosts?.includes(postId) ? "Post unsaved" : "Post saved! 🔖", "success");
  };

  // ---- MESSAGES ----
  const sendMessage = async (recipientId, text) => {
    if (!text.trim() || currentUser?.banned) return;
    const chatKey = [currentUser.id, recipientId].sort().join("-");
    try {
      await addDoc(collection(db, "messages"), {
        chatKey, senderId: currentUser.id, recipientId, text, ts: Date.now(), read: false,
      });
    } catch { addToast("Failed to send message", "error"); }
  };

  const markChatRead = useCallback(async (partnerId) => {
    if (!currentUser) return;
    const chatKey = [currentUser.id, partnerId].sort().join("-");
    const unread = firestoreMessages.filter(m => m.chatKey === chatKey && m.recipientId === currentUser.id && !m.read);
    for (const msg of unread) {
      try { await updateDoc(doc(db, "messages", msg.id), { read: true }); } catch {}
    }
  }, [firestoreMessages, currentUser]);

  // ---- STORIES ----
  const addStory = async (base64, text) => {
    if (currentUser?.banned) return;
    try {
      await addDoc(collection(db, "stories"), { authorId: currentUser.id, image: base64, text: text || null, ts: Date.now(), viewers: [] });
      addToast("Story uploaded! 📸", "success");
    } catch { addToast("Failed to upload story", "error"); }
  };

  const deleteStory = async (storyId) => {
    try { await deleteDoc(doc(db, "stories", storyId)); addToast("Story deleted", "success"); }
    catch { addToast("Failed to delete story", "error"); }
  };

  const recordStoryView = useCallback(async (storyId) => {
    if (!currentUser) return;
    const story = stories.find(s => s.id === storyId);
    if (!story || (story.viewers && story.viewers.includes(currentUser.id))) return;
    try { await updateDoc(doc(db, "stories", storyId), { viewers: arrayUnion(currentUser.id) }); } catch {}
  }, [currentUser, stories]);

  const shareToWhatsApp = (text) => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");

  // ---- GROUPS ----
  const createGroup = async () => {
    if (!groupCreateData.name.trim()) { addToast("Enter a group name", "error"); return; }
    const members = [...new Set([currentUser.id, ...groupCreateData.members])];
    try {
      const ref = await addDoc(collection(db, "groups"), {
        name: groupCreateData.name.trim(),
        image: groupCreateData.image || null,
        creatorId: currentUser.id,
        admins: [currentUser.id],
        members,
        ts: Date.now(),
        messages: [],
        settings: {
          lockChat: false,
          lockAddMember: false,
          lockNameChange: false,
          lockImageChange: false,
        },
      });
      setGroupCreateData({ name: "", image: null, members: [] });
      setShowCreateGroup(false);
      addToast("Group created! 🎉", "success");
    } catch { addToast("Failed to create group", "error"); }
  };

  const sendGroupMessage = async (groupId, text, type = "text", extra = {}) => {
    if (!text && type === "text") return;
    if (currentUser?.banned) return;
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    // Check lock
    if (group.settings?.lockChat) {
      const isAdmin = group.admins?.includes(currentUser.id);
      if (!isAdmin) { addToast("Chat is locked. Only admins can send messages.", "warning"); return; }
    }
    const msg = {
      id: generateId(),
      senderId: currentUser.id,
      text: text || "",
      type,
      ...extra,
      ts: Date.now(),
    };
    try { await updateDoc(doc(db, "groups", groupId), { messages: arrayUnion(msg) }); }
    catch { addToast("Failed to send", "error"); }
  };

  const leaveGroup = async (groupId) => {
    try {
      await updateDoc(doc(db, "groups", groupId), { members: arrayRemove(currentUser.id), admins: arrayRemove(currentUser.id) });
      setActiveGroup(null); setGroupPage("list");
      addToast("Left group", "info");
    } catch { addToast("Failed to leave", "error"); }
  };

  const deleteGroup = async (groupId) => {
    try { await deleteDoc(doc(db, "groups", groupId)); setActiveGroup(null); setGroupPage("list"); addToast("Group deleted", "success"); }
    catch { addToast("Failed to delete", "error"); }
  };

  const updateGroupSettings = async (groupId, settings) => {
    try { await updateDoc(doc(db, "groups", groupId), { settings }); addToast("Settings saved", "success"); }
    catch { addToast("Failed to save", "error"); }
  };

  const updateGroupInfo = async (groupId, updates) => {
    try { await updateDoc(doc(db, "groups", groupId), updates); addToast("Group updated", "success"); }
    catch { addToast("Failed to update", "error"); }
  };

  const promoteGroupAdmin = async (groupId, userId) => {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    const newAdmins = group.admins?.includes(userId)
      ? group.admins.filter(a => a !== userId)
      : [...(group.admins || []), userId];
    try { await updateDoc(doc(db, "groups", groupId), { admins: newAdmins }); addToast("Admin updated", "success"); }
    catch { addToast("Failed", "error"); }
  };

  const addGroupMember = async (groupId, userId) => {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    if (group.settings?.lockAddMember) {
      const isAdmin = group.admins?.includes(currentUser.id);
      if (!isAdmin) { addToast("Only admins can add members", "warning"); return; }
    }
    try { await updateDoc(doc(db, "groups", groupId), { members: arrayUnion(userId) }); addToast("Member added", "success"); }
    catch { addToast("Failed", "error"); }
  };

  const removeGroupMember = async (groupId, userId) => {
    try { await updateDoc(doc(db, "groups", groupId), { members: arrayRemove(userId), admins: arrayRemove(userId) }); addToast("Member removed", "success"); }
    catch { addToast("Failed", "error"); }
  };

  // ---- ADMIN ----
  const banUser = async (userId) => {
    if (userId === "admin") { setShowCannotBanAdmin(true); return; }
    const user = users.find(u => u.id === userId);
    const newBanned = !user?.banned;
    try { await updateDoc(doc(db, "users", userId), { banned: newBanned }); addToast(newBanned ? "User banned 🚫" : "User unbanned ✅", newBanned ? "warning" : "success"); }
    catch { addToast("Failed to update user", "error"); }
  };

  const saveAdminPermissions = async (userId, perms) => {
    try { await updateDoc(doc(db, "users", userId), { role: "admin", adminPermissions: perms }); setPermissionsModal(null); addToast("Admin permissions saved! 🔑", "success"); }
    catch { addToast("Failed to update permissions", "error"); }
  };

  const promoteToAdmin = (userId) => { const user = users.find(u => u.id === userId); if (user) setPermissionsModal(user); };

  const adminDeletePost = async (postId) => {
    try { await deleteDoc(doc(db, "posts", postId)); addToast("Post removed 🗑️", "success"); }
    catch { addToast("Failed to delete", "error"); }
  };

  const saveSuperAdminProfile = async (updates) => {
    const merged = { ...superAdminProfile, ...updates };
    const { id: _id, ...toSave } = merged;
    try {
      await setDoc(doc(db, "admin_profile", "main"), toSave, { merge: true });
      setSuperAdminProfile(merged);
      setCurrentUser(u => ({ ...u, ...updates }));
      addToast("Profile updated! ✨", "success");
    } catch { addToast("Failed to save profile", "error"); }
  };

  const searchResults = searchQuery.length > 1
    ? [...users, superAdminProfile].filter(u =>
      u.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.name?.toLowerCase().includes(searchQuery.toLowerCase())
    ) : [];

  const unreadMsgCount = totalUnreadMessages();

  const bg = darkMode ? "bg-[#0a0a12] text-white" : "bg-gray-100 text-gray-900";
  const cardBg = darkMode ? "bg-[#13131f] border-white/5" : "bg-white border-gray-200";
  const inputBg = darkMode ? "bg-[#1e1e30] border-white/10 text-white placeholder-white/30" : "bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400";
  const mutedText = darkMode ? "text-white/50" : "text-gray-400";
  const secondaryText = darkMode ? "text-white/70" : "text-gray-600";

  if (showCannotBanAdmin) {
    return (<div className={`min-h-screen ${bg}`}><Toast toasts={toasts} /><CannotBanAdminPopup onClose={() => setShowCannotBanAdmin(false)} /></div>);
  }

  if (showBanPopup && !banPopupDismissed) {
    return (<div className={`min-h-screen ${bg}`}><Toast toasts={toasts} /><BanPopup onClose={() => { setBanPopupDismissed(true); setShowBanPopup(false); }} /></div>);
  }

  // PIN GATE — show after auth, before entering the app
  if (pendingView && !pinVerified) {
    return (
      <div>
        <Toast toasts={toasts} />
        <SecretPinScreen onSuccess={handlePinSuccess} darkMode={darkMode} />
      </div>
    );
  }

  // ============================================================
  // AUTH VIEWS
  // ============================================================
  if (view === "login" || view === "signup") {
    return (
      <div className={`min-h-screen ${bg} flex items-center justify-center p-4 relative overflow-hidden`}>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-fuchsia-600/15 rounded-full blur-3xl" />
        </div>
        <Toast toasts={toasts} />
        <div className="w-full max-w-md relative z-10">
          <div className="text-center mb-10">
            <h1 className="text-5xl font-black bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent mb-2">BUDDYS</h1>
            <p className={`${mutedText} text-sm tracking-widest`}>WHERE FRIENDS CONNECT.</p>
          </div>
          <div className={`${cardBg} border rounded-3xl p-6 sm:p-8 backdrop-blur-xl`}>
            <h2 className="text-xl font-bold mb-6">{view === "login" ? "Welcome back" : "Join BUDDYS social"}</h2>
            {view === "signup" && (
              <div className="mb-4">
                <label className={`block text-xs ${mutedText} mb-1 uppercase tracking-wider`}>Full Name</label>
                <input className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 transition-colors`}
                  placeholder="Your full name" value={authData.name} onChange={e => setAuthData(d => ({ ...d, name: e.target.value }))} />
              </div>
            )}
            <div className="mb-4">
              <label className={`block text-xs ${mutedText} mb-1 uppercase tracking-wider`}>Email</label>
              <input className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 transition-colors`}
                placeholder="your@email.com" type="email" value={authData.email} onChange={e => setAuthData(d => ({ ...d, email: e.target.value }))} />
            </div>
            <div className="mb-6">
              <label className={`block text-xs ${mutedText} mb-1 uppercase tracking-wider`}>Password</label>
              <input className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 transition-colors`}
                placeholder="••••••••" type="password" value={authData.password} onChange={e => setAuthData(d => ({ ...d, password: e.target.value }))}
                onKeyDown={e => e.key === "Enter" && (view === "login" ? handleLogin() : handleSignup())} />
            </div>
            <button onClick={view === "login" ? handleLogin : handleSignup}
              className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all active:scale-95">
              {view === "login" ? "Sign In" : "Create Account"}
            </button>
            <p className={`text-center mt-4 text-sm ${mutedText}`}>
              {view === "login" ? "New to BUDDYS social? " : "Already have an account? "}
              <button className="text-violet-400 font-semibold hover:text-violet-300" onClick={() => setView(view === "login" ? "signup" : "login")}>
                {view === "login" ? "Sign up" : "Sign in"}
              </button>
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // ONBOARDING
  // ============================================================
  if (view === "onboarding") {
    const steps = [
      {
        title: "What's your username?", subtitle: "How others will find you",
        content: (
          <input className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500`}
            placeholder="@username" value={onboardingData.username}
            onChange={e => setOnboardingData(d => ({ ...d, username: e.target.value.replace(/\s+/g, "_").toLowerCase() }))} />
        )
      },
      {
        title: "Tell us about yourself", subtitle: "Your bio will appear on your profile",
        content: (
          <textarea className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 resize-none`}
            placeholder="Write something about yourself..." rows={4} value={onboardingData.bio}
            onChange={e => setOnboardingData(d => ({ ...d, bio: e.target.value }))} />
        )
      },
      {
        title: "Pick your interests", subtitle: "We'll personalize your feed",
        content: (
          <div className="flex flex-wrap gap-2">
            {INTERESTS_LIST.map(interest => (
              <button key={interest} onClick={() => setOnboardingData(d => ({
                ...d, interests: d.interests.includes(interest) ? d.interests.filter(i => i !== interest) : [...d.interests, interest]
              }))} className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${onboardingData.interests.includes(interest) ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white" : darkMode ? "bg-white/10 text-white/70 hover:bg-white/20" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                {interest}
              </button>
            ))}
          </div>
        )
      },
    ];
    const step = steps[onboardingStep];
    const isLast = onboardingStep === steps.length - 1;
    return (
      <div className={`min-h-screen ${bg} flex items-center justify-center p-4 relative overflow-hidden`}>
        <div className="absolute top-1/3 left-1/3 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />
        <Toast toasts={toasts} />
        <div className="w-full max-w-md z-10">
          <div className="flex justify-center mb-8 gap-2">
            {steps.map((_, i) => (
              <div key={i} className={`h-1 rounded-full transition-all duration-500 ${i <= onboardingStep ? "bg-gradient-to-r from-violet-500 to-fuchsia-500" : darkMode ? "bg-white/10" : "bg-gray-200"}`}
                style={{ width: i === onboardingStep ? 32 : 16 }} />
            ))}
          </div>
          <div className={`${cardBg} border rounded-3xl p-6 sm:p-8`}>
            <p className={`text-xs uppercase tracking-widest ${mutedText} mb-1`}>Step {onboardingStep + 1} of {steps.length}</p>
            <h2 className="text-2xl font-black mb-1">{step.title}</h2>
            <p className={`${mutedText} text-sm mb-6`}>{step.subtitle}</p>
            {step.content}
            <div className="flex gap-3 mt-8">
              {onboardingStep > 0 && (
                <button onClick={() => setOnboardingStep(s => s - 1)} className={`flex-1 py-3 rounded-xl font-semibold ${darkMode ? "bg-white/5 hover:bg-white/10" : "bg-gray-100 hover:bg-gray-200"} transition-colors`}>Back</button>
              )}
              <button onClick={isLast ? completeOnboarding : () => setOnboardingStep(s => s + 1)}
                className="flex-1 py-3 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all active:scale-95">
                {isLast ? "Get Started 🚀" : "Continue"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // SUPER ADMIN DASHBOARD
  // ============================================================
  if (view === "admin") {
    const totalPosts = posts.length;
    const totalUsers = users.length;
    const bannedCount = users.filter(u => u.banned).length;
    const adminNavItems = [
      { id: "dashboard", icon: "chart", label: "Dashboard" },
      { id: "users", icon: "users", label: "Users" },
      { id: "posts", icon: "grid", label: "Posts" },
      { id: "messages", icon: "msg", label: "Messages" },
      { id: "profile", icon: "user", label: "My Profile" },
      { id: "settings", icon: "settings", label: "Settings" },
    ];

    const AdminMediaPicker = ({ value, onChange }) => {
      const handleFile = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const isVideo = file.type.startsWith("video/");
        const isImage = file.type.startsWith("image/");
        if (!isVideo && !isImage) { addToast("Only images or videos allowed", "error"); return; }
        const base64 = await fileToBase64(file);
        onChange({ mediaFile: file, mediaPreview: base64, mediaType: isVideo ? "video" : "image" });
      };
      return (
        <div>
          <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed ${darkMode ? "border-white/20 hover:border-violet-500/60 text-white/50" : "border-gray-300 hover:border-violet-400 text-gray-400"} cursor-pointer transition-colors`}>
            <Icon name={value?.mediaType === "video" ? "video" : "image"} size={18} />
            <span className="text-sm">{value?.mediaPreview ? "Change file" : "Upload photo or video"}</span>
            <input type="file" accept="image/*,video/*" className="hidden" onChange={handleFile} />
          </label>
          {value?.mediaPreview && value?.mediaType === "image" && (
            <div className="relative mt-2">
              <img src={value.mediaPreview} alt="preview" className="w-full rounded-xl" style={{ maxHeight: "300px", objectFit: "contain", background: "#000" }} />
              <button onClick={() => onChange({ mediaFile: null, mediaPreview: null, mediaType: null })}
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center">
                <Icon name="close" size={14} className="text-white" />
              </button>
            </div>
          )}
          {value?.mediaPreview && value?.mediaType === "video" && (
            <div className="relative mt-2">
              <video src={value.mediaPreview} controls className="w-full rounded-xl" style={{ maxHeight: "300px" }} />
              <button onClick={() => onChange({ mediaFile: null, mediaPreview: null, mediaType: null })}
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center">
                <Icon name="close" size={14} className="text-white" />
              </button>
            </div>
          )}
        </div>
      );
    };

    const handleAdminStoryFile = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) { addToast("Only images for stories", "error"); return; }
      const base64 = await fileToBase64(file);
      setAdminStoryPreview(base64);
    };

    const createAdminPost = async () => {
      if (!adminNewPost.text && !adminNewPost.mediaPreview) { addToast("Add text or media", "error"); return; }
      try {
        await addDoc(collection(db, "posts"), {
          authorId: "admin", text: adminNewPost.text,
          image: adminNewPost.mediaType === "image" ? adminNewPost.mediaPreview : null,
          video: adminNewPost.mediaType === "video" ? adminNewPost.mediaPreview : null,
          likes: [], comments: [], ts: Date.now()
        });
        setAdminNewPost({ text: "", mediaFile: null, mediaPreview: null, mediaType: null });
        addToast("Post shared! 📢", "success");
        setAdminView("posts");
      } catch { addToast("Failed to post", "error"); }
    };

    const AdminChatView = () => {
      const [adminActiveChat, setAdminActiveChat] = useState(null);
      const [msgInput, setMsgInput] = useState("");
      const messagesEndRef = useRef(null);

      useEffect(() => {
        if (messagesEndRef.current) messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
      }, [firestoreMessages, adminActiveChat]);

      const chatMessages = adminActiveChat ? getChatMessages("admin", adminActiveChat) : [];
      const chatUser = adminActiveChat ? getUser(adminActiveChat) : null;

      if (adminActiveChat && chatUser) {
        return (
          <div className="flex flex-col" style={{ height: "calc(100vh - 10rem)" }}>
            <button onClick={() => setAdminActiveChat(null)} className={`flex items-center gap-2 ${mutedText} mb-4 hover:text-violet-400 transition-colors`}>
              <Icon name="arrow" size={18} /> Back to Messages
            </button>
            <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/5">
              <Avatar user={chatUser} size={44} />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold">{chatUser?.name}</p>
                  <UserRoleTag user={chatUser} />
                </div>
                <OnlineStatus user={chatUser} />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {chatMessages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full">
                  <Avatar user={chatUser} size={56} className="mb-3" />
                  <p className="font-semibold">{chatUser?.name}</p>
                  <p className={`text-sm ${mutedText}`}>Start a conversation</p>
                </div>
              )}
              {chatMessages.map(msg => {
                const isOwn = msg.senderId === "admin";
                return (
                  <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"} gap-2`}>
                    {!isOwn && <Avatar user={chatUser} size={28} />}
                    <div className={`max-w-xs sm:max-w-sm px-4 py-2.5 rounded-2xl text-sm break-words ${isOwn ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white rounded-br-sm" : darkMode ? "bg-white/10 rounded-bl-sm" : "bg-gray-100 rounded-bl-sm"}`}>
                      {msg.text}
                      <p className={`text-xs mt-1 ${isOwn ? "text-white/60" : mutedText}`}>{timeAgo(msg.ts)}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            <div className={`flex items-center gap-2 mt-4 ${inputBg} border rounded-2xl px-4 py-2`}>
              <input className="flex-1 bg-transparent text-sm outline-none min-w-0" placeholder="Type a message..."
                value={msgInput} onChange={e => setMsgInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && msgInput.trim()) { sendMessage(adminActiveChat, msgInput); setMsgInput(""); } }} />
              <button onClick={() => { if (msgInput.trim()) { sendMessage(adminActiveChat, msgInput); setMsgInput(""); } }}
                className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center flex-shrink-0">
                <Icon name="send" size={14} className="text-white" />
              </button>
            </div>
          </div>
        );
      }

      return (
        <div>
          <h1 className="text-xl sm:text-2xl font-black mb-6">Messages</h1>
          <div className={`${cardBg} border rounded-2xl overflow-hidden`}>
            {users.length === 0 && (
              <div className="p-12 text-center">
                <Icon name="msg" size={32} className={`${mutedText} mx-auto mb-3`} />
                <p className={mutedText}>No users registered yet</p>
              </div>
            )}
            {users.map((user, i) => {
              const msgs = getChatMessages("admin", user.id);
              const lastMsg = msgs[msgs.length - 1];
              const unread = msgs.filter(m => m.senderId !== "admin" && !m.read).length;
              return (
                <button key={user.id} onClick={() => setAdminActiveChat(user.id)}
                  className={`w-full flex items-center gap-3 p-4 hover:bg-white/3 transition-colors text-left ${i > 0 ? `border-t ${darkMode ? "border-white/5" : "border-gray-100"}` : ""}`}>
                  <div className="relative flex-shrink-0">
                    <Avatar user={user} size={48} />
                    <span className={`absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full border-2 border-[#13131f] ${user.online ? "bg-emerald-400" : "bg-gray-500"}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold">{user.name}</p>
                      <UserRoleTag user={user} />
                      {user.banned && <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400">Banned</span>}
                    </div>
                    <OnlineStatus user={user} />
                  </div>
                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                    {lastMsg && <span className={`text-xs ${mutedText}`}>{timeAgo(lastMsg.ts)}</span>}
                    {unread > 0 && <span className="w-5 h-5 bg-violet-500 rounded-full text-white text-xs flex items-center justify-center">{unread}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    };

    return (
      <div className={`min-h-screen ${bg} flex`}>
        <Toast toasts={toasts} />
        {showCannotBanAdmin && <CannotBanAdminPopup onClose={() => setShowCannotBanAdmin(false)} />}
        {permissionsModal && (
          <AdminPermissionsModal user={permissionsModal} onSave={saveAdminPermissions} onClose={() => setPermissionsModal(null)} darkMode={darkMode} />
        )}

        <aside className={`${cardBg} border-r w-56 xl:w-64 flex-shrink-0 flex-col hidden md:flex fixed h-full z-40`}>
          <div className="p-4 xl:p-6 border-b border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center flex-shrink-0">
                <Icon name="shield" size={16} className="text-white" />
              </div>
              <div>
                <p className="font-black text-sm">BUDDYS ADMIN</p>
                <p className={`text-xs ${mutedText}`}>Control Panel</p>
              </div>
            </div>
          </div>
          <nav className="flex-1 p-3 xl:p-4 space-y-1 overflow-y-auto">
            {adminNavItems.map(item => (
              <button key={item.id} onClick={() => setAdminView(item.id)}
                className={`w-full flex items-center gap-3 px-3 xl:px-4 py-3 rounded-xl text-sm font-medium transition-all ${adminView === item.id ? "bg-gradient-to-r from-violet-600/30 to-fuchsia-600/30 text-violet-400" : `${mutedText} hover:bg-white/5`}`}>
                <Icon name={item.icon} size={18} />
                {item.label}
                {item.id === "users" && <span className="ml-auto text-xs bg-violet-500/20 text-violet-400 px-2 py-0.5 rounded-full">{totalUsers}</span>}
              </button>
            ))}
          </nav>
          <div className="p-3 xl:p-4 border-t border-white/5">
            <div className="flex items-center gap-3 mb-3">
              <Avatar user={currentUser} size={36} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-sm font-semibold truncate">{currentUser?.name}</p>
                  <MainAdminTag />
                </div>
                <p className={`text-xs ${mutedText} truncate`}>admin@buddys.app</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setDarkMode(d => !d)} className={`flex-1 py-2 rounded-xl text-xs font-medium ${darkMode ? "bg-white/5 hover:bg-white/10" : "bg-gray-100 hover:bg-gray-200"} flex items-center justify-center gap-1 transition-colors`}>
                <Icon name={darkMode ? "sun" : "moon"} size={14} />
                {darkMode ? "Light" : "Dark"}
              </button>
              <button onClick={handleLogout} className="flex-1 py-2 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 flex items-center justify-center gap-1 transition-colors">
                <Icon name="logout" size={14} />
                Logout
              </button>
            </div>
          </div>
        </aside>

        <main className="flex-1 md:ml-56 xl:ml-64 overflow-auto p-3 sm:p-4 md:p-6 pb-24 md:pb-6">
          {adminView === "dashboard" && (
            <div>
              <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
                <h1 className="text-xl sm:text-2xl font-black">Dashboard Overview</h1>
                <div className="flex items-center gap-2 flex-wrap">
                  <MainAdminTag />
                  <span className={`text-sm font-semibold ${mutedText}`}>{currentUser?.name}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                {[
                  { label: "Total Users", value: totalUsers, icon: "users", color: "from-violet-500 to-fuchsia-500" },
                  { label: "Total Posts", value: totalPosts, icon: "grid", color: "from-blue-500 to-cyan-500" },
                  { label: "Active Stories", value: stories.filter(s => Date.now() - s.ts < 86400000).length, icon: "camera", color: "from-emerald-500 to-teal-500" },
                  { label: "Banned Users", value: bannedCount, icon: "ban", color: "from-red-500 to-orange-500" },
                ].map(stat => (
                  <div key={stat.label} className={`${cardBg} border rounded-2xl p-4`}>
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${stat.color} flex items-center justify-center mb-3`}>
                      <Icon name={stat.icon} size={18} className="text-white" />
                    </div>
                    <p className="text-2xl font-black">{stat.value}</p>
                    <p className={`text-xs ${mutedText} mt-1`}>{stat.label}</p>
                  </div>
                ))}
              </div>
              <div className={`${cardBg} border rounded-2xl p-5`}>
                <h2 className="font-bold mb-4">Recent Posts</h2>
                <div className="space-y-3">
                  {posts.slice(0, 8).map(post => {
                    const author = getUser(post.authorId);
                    return (
                      <div key={post.id} className={`flex items-center gap-3 p-3 rounded-xl ${darkMode ? "bg-white/3" : "bg-gray-50"}`}>
                        <Avatar user={author} size={36} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-semibold">{author?.name || "Unknown"}</p>
                            <UserRoleTag user={author} />
                          </div>
                          <p className={`text-xs ${mutedText} truncate`}>{post.text || "Shared media"}</p>
                        </div>
                        <span className={`text-xs ${mutedText} flex-shrink-0`}>{timeAgo(post.ts)}</span>
                        <button onClick={() => adminDeletePost(post.id)} className="text-red-400 hover:text-red-300 flex-shrink-0">
                          <Icon name="trash" size={16} />
                        </button>
                      </div>
                    );
                  })}
                  {posts.length === 0 && <p className={`text-sm ${mutedText} text-center py-4`}>No posts yet</p>}
                </div>
              </div>
            </div>
          )}

          {adminView === "users" && (
            <div>
              <div className="flex items-center gap-3 mb-6">
                <h1 className="text-xl sm:text-2xl font-black flex-1">All Users</h1>
                <span className={`text-sm ${mutedText}`}>{users.length} registered</span>
              </div>
              {users.length === 0 ? (
                <div className={`${cardBg} border rounded-2xl p-12 text-center`}>
                  <Icon name="users" size={32} className={`${mutedText} mx-auto mb-3`} />
                  <p className={mutedText}>No users registered yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {users.map(user => (
                    <div key={user.id} className={`${cardBg} border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4`}>
                      <div className="relative flex-shrink-0">
                        <Avatar user={user} size={48} />
                        <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#13131f] ${user.online ? "bg-emerald-400" : "bg-gray-500"}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{user.name}</p>
                          <UserRoleTag user={user} />
                          {user.banned && <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 font-medium">Banned</span>}
                        </div>
                        <p className={`text-xs ${mutedText}`}>@{user.username} · {user.email}</p>
                        <OnlineStatus user={user} />
                        {user.role === "admin" && user.adminPermissions?.length > 0 && (
                          <p className="text-xs text-violet-400 mt-1">
                            Permissions: {user.adminPermissions.map(id => ADMIN_PERMISSIONS_LIST.find(p => p.id === id)?.label).filter(Boolean).join(", ")}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => promoteToAdmin(user.id)}
                          className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${user.role === "admin" ? "bg-violet-500/20 text-violet-400 hover:bg-violet-500/30" : darkMode ? "bg-white/5 text-white/60 hover:bg-violet-500/20 hover:text-violet-400" : "bg-gray-100 text-gray-600 hover:bg-violet-100 hover:text-violet-600"}`}>
                          {user.role === "admin" ? "✏️ Edit Perms" : "Make Admin"}
                        </button>
                        {user.role === "admin" && (
                          <button onClick={async () => { await updateDoc(doc(db, "users", user.id), { role: "user", adminPermissions: [] }); addToast("Admin role revoked", "info"); }}
                            className="text-xs px-3 py-1.5 rounded-lg font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Revoke</button>
                        )}
                        <button onClick={() => banUser(user.id)}
                          className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${user.banned ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30" : "bg-red-500/20 text-red-400 hover:bg-red-500/30"}`}>
                          {user.banned ? "Unban" : "Ban"}
                        </button>
                        <button onClick={() => setAdminView("messages")}
                          className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${darkMode ? "bg-white/5 text-white/60 hover:bg-violet-500/20 hover:text-violet-400" : "bg-gray-100 text-gray-600"}`}>
                          Message
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {adminView === "posts" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h1 className="text-xl sm:text-2xl font-black">Content</h1>
                <button onClick={() => setAdminView("createPost")} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-bold hover:from-violet-500 hover:to-fuchsia-500 transition-all">
                  <Icon name="plus" size={16} /> New Post
                </button>
              </div>
              <div className="space-y-4">
                {posts.length === 0 && <p className={`text-center ${mutedText} py-12`}>No posts yet</p>}
                {posts.map(post => {
                  const author = getUser(post.authorId);
                  return (
                    <div key={post.id} className={`${cardBg} border rounded-2xl p-5`}>
                      <div className="flex items-center gap-3 mb-3">
                        <Avatar user={author} size={36} />
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm">{author?.name || "Unknown"}</p>
                            <UserRoleTag user={author} />
                          </div>
                          <p className={`text-xs ${mutedText}`}>{timeAgo(post.ts)}</p>
                        </div>
                        <button onClick={() => adminDeletePost(post.id)} className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors">
                          <Icon name="trash" size={14} /> Remove
                        </button>
                      </div>
                      {post.text && <p className={`text-sm ${secondaryText} mb-2`}>{post.text}</p>}
                      {post.image && <img src={post.image} alt="" className="w-full rounded-xl" style={{ maxHeight: "400px", objectFit: "contain", background: "#000" }} />}
                      {post.video && <video src={post.video} controls className="w-full rounded-xl" style={{ maxHeight: "400px" }} />}
                      <div className={`flex gap-4 mt-3 pt-3 border-t ${darkMode ? "border-white/5" : "border-gray-100"}`}>
                        <span className={`text-xs ${mutedText}`}>{post.likes?.length || 0} likes</span>
                        <span className={`text-xs ${mutedText}`}>{post.comments?.length || 0} comments</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {adminView === "createPost" && (
            <div>
              <button onClick={() => setAdminView("posts")} className={`flex items-center gap-2 ${mutedText} mb-4 hover:text-violet-400 transition-colors`}>
                <Icon name="arrow" size={18} /> Back to Posts
              </button>
              <h1 className="text-xl sm:text-2xl font-black mb-6">Create Post</h1>
              <div className={`${cardBg} border rounded-2xl p-6`}>
                <div className="flex gap-3 mb-4 items-center">
                  <Avatar user={currentUser} size={48} />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold">{currentUser?.name}</p>
                      <MainAdminTag />
                    </div>
                    <p className={`text-xs ${mutedText}`}>@{currentUser?.username}</p>
                  </div>
                </div>
                <textarea className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 resize-none mb-3`}
                  placeholder="What's on your mind?" rows={5} value={adminNewPost.text} onChange={e => setAdminNewPost(d => ({ ...d, text: e.target.value }))} />
                <div className={`border ${darkMode ? "border-white/5" : "border-gray-100"} rounded-xl p-4 mb-4`}>
                  <AdminMediaPicker value={adminNewPost} onChange={(media) => setAdminNewPost(d => ({ ...d, ...media }))} />
                </div>
                <button onClick={createAdminPost}
                  className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all active:scale-95">
                  Share Post 👑
                </button>
              </div>
              <div className={`${cardBg} border rounded-2xl p-6 mt-4`}>
                <h3 className="font-bold mb-4 flex items-center gap-2">
                  <Icon name="camera" size={18} className="text-violet-400" /> Upload a Story
                </h3>
                {!adminShowAddStory ? (
                  <button onClick={() => setAdminShowAddStory(true)}
                    className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed ${darkMode ? "border-white/20 hover:border-violet-500/60 text-white/50" : "border-gray-300 hover:border-violet-400 text-gray-400"} cursor-pointer transition-colors text-sm`}>
                    <Icon name="upload" size={18} /> Upload Story Image
                  </button>
                ) : (
                  <div>
                    <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed ${darkMode ? "border-white/20 hover:border-violet-500/60 text-white/50" : "border-gray-300 hover:border-violet-400 text-gray-400"} cursor-pointer transition-colors mb-2`}>
                      <Icon name="upload" size={18} />
                      <span className="text-sm">{adminStoryPreview ? "Change image" : "Upload story image"}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleAdminStoryFile} />
                    </label>
                    {adminStoryPreview && <img src={adminStoryPreview} alt="preview" className="w-full rounded-xl mb-2" style={{ maxHeight: "300px", objectFit: "contain", background: "#000" }} />}
                    <input className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-sm mb-2 outline-none focus:border-violet-500`}
                      placeholder="Story caption (optional)..." value={adminStoryText} onChange={e => setAdminStoryText(e.target.value)} />
                    <div className="flex gap-2">
                      <button onClick={() => { setAdminShowAddStory(false); setAdminStoryPreview(null); setAdminStoryText(""); }}
                        className={`flex-1 py-2 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>Cancel</button>
                      <button onClick={async () => {
                        if (adminStoryPreview) { await addStory(adminStoryPreview, adminStoryText); setAdminStoryPreview(null); setAdminStoryText(""); setAdminShowAddStory(false); }
                        else addToast("Please select an image", "error");
                      }} className="flex-1 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">
                        Share Story 👑
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {adminView === "messages" && <AdminChatView />}

          {adminView === "profile" && (
            <div>
              <h1 className="text-xl sm:text-2xl font-black mb-6">My Profile</h1>
              <div className={`${cardBg} border rounded-2xl p-6 mb-4`}>
                <div className="flex items-start gap-4 flex-wrap">
                  <div className="relative">
                    <Avatar user={currentUser} size={80} />
                    <label className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-violet-600 flex items-center justify-center cursor-pointer border-2 border-[#13131f]">
                      <Icon name="camera" size={12} className="text-white" />
                      <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                        const file = e.target.files[0];
                        if (!file) return;
                        const base64 = await fileToBase64(file);
                        await saveSuperAdminProfile({ avatar: base64 });
                      }} />
                    </label>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {!adminEditMode ? (
                        <h2 className="text-xl font-black">{currentUser?.name}</h2>
                      ) : (
                        <input className={`${inputBg} border rounded-xl px-3 py-1.5 text-sm outline-none focus:border-violet-500 font-black text-lg`}
                          value={adminEditData.name} onChange={e => setAdminEditData(d => ({ ...d, name: e.target.value }))} />
                      )}
                      <MainAdminTag />
                    </div>
                    {!adminEditMode ? (
                      <p className={`text-sm ${mutedText}`}>@{currentUser?.username}</p>
                    ) : (
                      <input className={`${inputBg} border rounded-xl px-3 py-1.5 text-sm outline-none focus:border-violet-500 mt-1 w-full`}
                        value={adminEditData.username} onChange={e => setAdminEditData(d => ({ ...d, username: e.target.value }))} placeholder="username" />
                    )}
                    {!adminEditMode ? (
                      <p className={`text-sm ${secondaryText} mt-2`}>{currentUser?.bio}</p>
                    ) : (
                      <textarea className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-sm outline-none focus:border-violet-500 resize-none mt-2`}
                        value={adminEditData.bio} onChange={e => setAdminEditData(d => ({ ...d, bio: e.target.value }))} rows={2} placeholder="Bio" />
                    )}
                  </div>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  {adminEditMode ? (
                    <>
                      <button onClick={() => setAdminEditMode(false)} className={`px-4 py-2 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>Cancel</button>
                      <button onClick={async () => { await saveSuperAdminProfile(adminEditData); setAdminEditMode(false); }} className="px-4 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">Save Profile</button>
                    </>
                  ) : (
                    <button onClick={() => setAdminEditMode(true)} className={`px-4 py-2 rounded-xl text-sm font-medium ${darkMode ? "bg-white/5 hover:bg-white/10" : "bg-gray-100 hover:bg-gray-200"} transition-colors flex items-center gap-2`}>
                      <Icon name="edit" size={14} /> Edit Profile
                    </button>
                  )}
                </div>
              </div>
              <h3 className="font-bold mb-3">My Posts</h3>
              {posts.filter(p => p.authorId === "admin").length === 0 ? (
                <div className={`${cardBg} border rounded-2xl p-12 text-center`}>
                  <Icon name="grid" size={32} className={`${mutedText} mx-auto mb-3`} />
                  <p className={mutedText}>No posts yet</p>
                  <button onClick={() => setAdminView("createPost")} className="mt-3 px-5 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">Create your first post</button>
                </div>
              ) : posts.filter(p => p.authorId === "admin").map(post => (
                <div key={post.id} className={`${cardBg} border rounded-2xl p-5 mb-4`}>
                  <div className="flex items-center gap-3 mb-3">
                    <Avatar user={currentUser} size={36} />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">{currentUser?.name}</p>
                        <MainAdminTag />
                      </div>
                      <p className={`text-xs ${mutedText}`}>{timeAgo(post.ts)}</p>
                    </div>
                    <button onClick={() => adminDeletePost(post.id)} className="text-red-400 hover:text-red-300">
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                  {post.text && <p className={`text-sm ${secondaryText} mb-2`}>{post.text}</p>}
                  {post.image && <img src={post.image} alt="" className="w-full rounded-xl" style={{ maxHeight: "400px", objectFit: "contain", background: "#000" }} />}
                  {post.video && <video src={post.video} controls className="w-full max-h-64 rounded-xl" />}
                </div>
              ))}
            </div>
          )}

          {adminView === "settings" && (
            <div>
              <h1 className="text-xl sm:text-2xl font-black mb-6">Admin Settings</h1>
              <div className={`${cardBg} border rounded-2xl p-6`}>
                <h3 className="font-bold mb-4">Platform Controls</h3>
                <div className="space-y-4">
                  {[
                    { key: "allow_registrations", label: "Allow new registrations", desc: "Users can create new accounts" },
                    { key: "enable_stories", label: "Enable story uploads", desc: "Users can post stories" },
                    { key: "enable_messages", label: "Enable direct messages", desc: "Users can message each other" },
                  ].map((ctrl) => {
                    const isOn = platformSettings[ctrl.key];
                    return (
                      <div key={ctrl.key} className={`flex items-center justify-between p-4 rounded-xl ${darkMode ? "bg-white/3" : "bg-gray-50"}`}>
                        <div>
                          <p className="font-medium text-sm">{ctrl.label}</p>
                          <p className={`text-xs ${mutedText}`}>{ctrl.desc}</p>
                        </div>
                        <button onClick={() => setPlatformSettings(s => ({ ...s, [ctrl.key]: !s[ctrl.key] }))}
                          className={`relative w-12 h-6 rounded-full transition-all duration-300 flex-shrink-0 ${isOn ? "bg-violet-500" : darkMode ? "bg-white/20" : "bg-gray-300"}`} style={{ minWidth: 48 }}>
                          <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all duration-300 ${isOn ? "right-1" : "left-1"}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className={`${cardBg} border rounded-2xl p-6 mt-4`}>
                <h3 className="font-bold mb-4">Admin Permissions Overview</h3>
                <div className="space-y-2">
                  {users.filter(u => u.role === "admin").length === 0 ? (
                    <p className={`text-sm ${mutedText}`}>No sub-admins yet. Go to Users to promote someone.</p>
                  ) : users.filter(u => u.role === "admin").map(u => (
                    <div key={u.id} className={`flex items-center gap-3 p-3 rounded-xl ${darkMode ? "bg-white/3" : "bg-gray-50"}`}>
                      <Avatar user={u} size={36} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold">{u.name}</p>
                          <AdminTag />
                        </div>
                        <p className={`text-xs ${mutedText} truncate`}>{(u.adminPermissions || []).map(id => ADMIN_PERMISSIONS_LIST.find(p => p.id === id)?.label).filter(Boolean).join(", ") || "No permissions"}</p>
                      </div>
                      <button onClick={() => setPermissionsModal(u)} className="text-xs px-3 py-1.5 rounded-lg bg-violet-500/20 text-violet-400 hover:bg-violet-500/30 flex-shrink-0">Edit</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        <div className={`md:hidden fixed bottom-0 left-0 right-0 ${cardBg} border-t flex z-40`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          {adminNavItems.map(item => (
            <button key={item.id} onClick={() => setAdminView(item.id)}
              className={`flex-1 py-3 flex flex-col items-center gap-0.5 transition-colors ${adminView === item.id ? "text-violet-400" : mutedText}`}>
              <Icon name={item.icon} size={20} />
              <span className="text-xs">{item.label}</span>
            </button>
          ))}
          <button onClick={handleLogout} className="flex-1 py-3 flex flex-col items-center gap-0.5 text-red-400">
            <Icon name="logout" size={20} />
            <span className="text-xs">Logout</span>
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // MAIN APP
  // ============================================================
  const isSubAdmin = currentUser?.role === "admin";
  const canBanUsers = isSubAdmin && currentUser?.adminPermissions?.includes("ban_users");

  const subAdminBanUser = async (userId) => {
    if (userId === "admin") { setShowCannotBanAdmin(true); return; }
    const user = users.find(u => u.id === userId);
    const newBanned = !user?.banned;
    try { await updateDoc(doc(db, "users", userId), { banned: newBanned }); addToast(newBanned ? "User banned 🚫" : "User unbanned ✅", newBanned ? "warning" : "success"); }
    catch { addToast("Failed", "error"); }
  };

  // ---- STORY VIEWER ----
  const StoryViewer = () => {
    const [idx, setIdx] = useState(0);
    const [progress, setProgress] = useState(0);
    const [showViewers, setShowViewers] = useState(false);
    const storyGroup = stories.filter(s => s.authorId === viewingStory && Date.now() - s.ts < 86400000);
    const story = storyGroup[idx];
    const isOwnStory = story?.authorId === currentUser?.id || currentUser?.id === "admin";

    useEffect(() => { if (story && currentUser) recordStoryView(story.id); }, [story?.id]); // eslint-disable-line
    useEffect(() => { setProgress(0); }, [idx]);
    useEffect(() => {
      if (!story) { setViewingStory(null); return; }
      const timer = setInterval(() => {
        setProgress(p => {
          if (p >= 100) { if (idx < storyGroup.length - 1) { setIdx(i => i + 1); return 0; } else { setViewingStory(null); return 0; } }
          return p + 2;
        });
      }, 100);
      return () => clearInterval(timer);
    }, [idx, story]); // eslint-disable-line

    if (!story) return null;
    const author = getUser(story.authorId);
    const isAdminStory = story.authorId === "admin";
    const viewCount = (story.viewers || []).length;

    return (
      <>
        {showViewers && <StoryViewersModal story={story} onClose={() => setShowViewers(false)} getUser={getUser} darkMode={darkMode} />}
        <div className="fixed inset-0 z-50 bg-black flex items-center justify-center" onClick={() => setViewingStory(null)}>
          <div className="relative bg-black flex items-center justify-center" style={{ width: "100%", height: "100%", maxWidth: "480px", margin: "0 auto" }} onClick={e => e.stopPropagation()}>
            <div className="absolute top-0 left-0 right-0 z-10 p-3 pt-safe">
              <div className="flex gap-1 mb-3">
                {storyGroup.map((_, i) => (
                  <div key={i} className="flex-1 h-0.5 rounded-full bg-white/30">
                    <div className="h-full rounded-full bg-white transition-all duration-100" style={{ width: i < idx ? "100%" : i === idx ? `${progress}%` : "0%" }} />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Avatar user={author} size={32} />
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold text-sm">{author?.name}</p>
                  {isAdminStory && <MainAdminTag />}
                </div>
                <span className="text-white/60 text-xs">{timeAgo(story.ts)}</span>
                {storyGroup.length > 1 && <span className="text-white/60 text-xs">{idx + 1}/{storyGroup.length}</span>}
              </div>
            </div>
            <img src={story.image} alt="story" style={{ width: "100%", height: "100vh", objectFit: "contain", display: "block" }} />
            {story.text && (
              <div className="absolute bottom-20 left-0 right-0 flex justify-center px-6 z-10">
                <p className="text-white text-lg font-bold text-center bg-black/40 rounded-2xl px-4 py-2 backdrop-blur-sm break-words max-w-full">{story.text}</p>
              </div>
            )}
            <div className="absolute bottom-6 left-0 right-0 flex justify-center z-10">
              <button onClick={(e) => { e.stopPropagation(); if (isOwnStory) setShowViewers(true); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-full bg-black/40 backdrop-blur-sm ${isOwnStory ? "cursor-pointer hover:bg-black/60" : "cursor-default"}`}>
                <Icon name="eye" size={16} className="text-white/80" />
                <span className="text-white/80 text-sm font-medium">{viewCount} {viewCount === 1 ? "view" : "views"}</span>
                {isOwnStory && <Icon name="arrow" size={14} className="text-white/50 rotate-180" />}
              </button>
            </div>
            <button className="absolute left-0 top-0 bottom-0 w-1/3 z-20 opacity-0" onClick={(e) => { e.stopPropagation(); if (idx > 0) setIdx(i => i - 1); else setViewingStory(null); }} />
            <button className="absolute right-0 top-0 bottom-0 w-1/3 z-20 opacity-0" onClick={(e) => { e.stopPropagation(); if (idx < storyGroup.length - 1) setIdx(i => i + 1); else setViewingStory(null); }} />
            <button onClick={() => setViewingStory(null)} className="absolute top-4 right-4 z-30 w-8 h-8 rounded-full bg-black/30 flex items-center justify-center">
              <Icon name="close" size={16} className="text-white" />
            </button>
          </div>
        </div>
      </>
    );
  };

  // ---- POST CARD ----
  const PostCard = ({ post }) => {
    const [showComments, setShowComments] = useState(false);
    const [commentText, setCommentText] = useState("");
    const author = getUser(post.authorId);
    const isLiked = post.likes?.includes(currentUser?.id);
    const isSaved = currentUser?.savedPosts?.includes(post.id);
    const isOwnPost = post.authorId === currentUser?.id;
    const isBanned = currentUser?.banned;
    const isAdminPost = post.authorId === "admin";

    return (
      <div className={`${cardBg} border rounded-2xl overflow-hidden mb-4`}>
        {isAdminPost && (
          <div style={{ background: "linear-gradient(90deg,rgba(124,58,237,0.15),rgba(217,70,239,0.1))", borderBottom: "1px solid rgba(168,85,247,0.2)" }}
            className="px-4 py-1.5 flex items-center gap-2">
            <Icon name="crown" size={12} className="text-violet-400" />
            <span className="text-xs text-violet-400 font-semibold">Official post from the Main Admin</span>
          </div>
        )}
        <div className="p-4 pb-3">
          <div className="flex items-center gap-3 mb-3">
            <button onClick={() => { setViewingProfile(author?.id); setPage("userProfile"); }}>
              <Avatar user={author} size={44} />
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={() => { setViewingProfile(author?.id || "admin"); setPage("userProfile"); }} className="font-bold hover:underline text-left">{author?.name || "Unknown User"}</button>
                <UserRoleTag user={author} />
              </div>
              <p className={`text-xs ${mutedText}`}>@{author?.username} · {timeAgo(post.ts)}</p>
            </div>
            {isOwnPost && (
              <button onClick={() => deletePost(post.id)} className={`${mutedText} hover:text-red-400 transition-colors`}>
                <Icon name="trash" size={18} />
              </button>
            )}
          </div>
          {post.text && <p className={`${secondaryText} text-sm mb-3 leading-relaxed break-words`}>{post.text}</p>}
        </div>
        {post.image && (
          <div className="w-full bg-black flex items-center justify-center">
            <img src={post.image} alt="" style={{ width: "100%", maxHeight: "500px", objectFit: "contain", display: "block" }} />
          </div>
        )}
        {post.video && <video src={post.video} controls style={{ width: "100%", maxHeight: "500px", display: "block", background: "#000" }} />}
        <div className="p-4 pt-3">
          <div className={`flex items-center justify-between mb-3 pb-3 border-b ${darkMode ? "border-white/5" : "border-gray-100"}`}>
            <div className="flex items-center gap-1">
              {post.likes?.length > 0 && <div className="w-5 h-5 rounded-full bg-gradient-to-br from-red-500 to-pink-500 flex items-center justify-center"><Icon name="heartFill" size={10} className="text-white" /></div>}
              <span className={`text-xs ${mutedText}`}>{post.likes?.length || 0} likes</span>
            </div>
            <button onClick={() => setShowComments(s => !s)} className={`text-xs ${mutedText} hover:text-violet-400`}>{post.comments?.length || 0} comments</button>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            <button onClick={() => !isBanned && likePost(post.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all ${isBanned ? "opacity-40 cursor-not-allowed" : "hover:scale-105"} ${isLiked ? "text-red-400" : mutedText + " hover:text-red-400"}`}>
              <Icon name={isLiked ? "heartFill" : "heart"} size={18} /> Like
            </button>
            <button onClick={() => !isBanned && setShowComments(s => !s)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium ${mutedText} ${isBanned ? "opacity-40 cursor-not-allowed" : "hover:text-violet-400"} transition-colors`}>
              <Icon name="comment" size={18} /> Comment
            </button>
            <button onClick={() => shareToWhatsApp(`${author?.name}: ${post.text || "Check this out!"} on BUDDYS social`)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium ${mutedText} hover:text-emerald-400 transition-colors`}>
              <Icon name="share" size={18} /> Share
            </button>
            <button onClick={() => savePost(post.id)}
              className={`ml-auto flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${isSaved ? "text-violet-400" : mutedText + " hover:text-violet-400"}`}>
              <Icon name={isSaved ? "bookmarkFill" : "bookmark"} size={18} />
            </button>
          </div>
          {showComments && (
            <div className="mt-3 pt-3 border-t border-white/5">
              <div className="space-y-3 mb-3 max-h-48 overflow-y-auto">
                {post.comments?.map(c => {
                  const cAuthor = getUser(c.authorId);
                  return (
                    <div key={c.id} className="flex gap-2">
                      <Avatar user={cAuthor} size={28} />
                      <div className={`flex-1 ${darkMode ? "bg-white/5" : "bg-gray-50"} rounded-xl px-3 py-2`}>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-semibold">{cAuthor?.name || "Unknown"}</p>
                          <UserRoleTag user={cAuthor} />
                        </div>
                        <p className={`text-xs ${secondaryText} mt-0.5 break-words`}>{c.text}</p>
                        <span className={`text-xs ${mutedText}`}>{timeAgo(c.ts)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {!isBanned && (
                <div className="flex gap-2">
                  <Avatar user={currentUser} size={28} />
                  <div className={`flex-1 flex items-center gap-2 ${darkMode ? "bg-white/5" : "bg-gray-50"} rounded-xl px-3`}>
                    <input className="flex-1 bg-transparent text-xs py-2 outline-none placeholder-white/30 min-w-0"
                      placeholder="Write a comment..." value={commentText}
                      onChange={e => setCommentText(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") { addComment(post.id, commentText); setCommentText(""); } }} />
                    <button onClick={() => { addComment(post.id, commentText); setCommentText(""); }} className="text-violet-400">
                      <Icon name="send" size={14} />
                    </button>
                  </div>
                </div>
              )}
              {isBanned && <p className="text-xs text-red-400 text-center py-2">Your account is banned — interactions disabled</p>}
            </div>
          )}
        </div>
      </div>
    );
  };

  // ---- USER PROFILE VIEW ----
  const UserProfileView = ({ userId }) => {
    const isSuperAdmin = userId === "admin";
    const profileUser = isSuperAdmin ? superAdminProfile : (userId === currentUser?.id ? currentUser : getUser(userId));
    const [editMode, setEditMode] = useState(false);
    const [editData, setEditData] = useState({ bio: profileUser?.bio || "", username: profileUser?.username || "" });
    const userPosts = posts.filter(p => p.authorId === userId);
    const isOwnProfile = userId === currentUser?.id;

    useEffect(() => {
      if (!editMode) setEditData({ bio: profileUser?.bio || "", username: profileUser?.username || "" });
    }, [profileUser?.bio, profileUser?.username]); // eslint-disable-line

    const saveProfile = async () => {
      try { await updateDoc(doc(db, "users", currentUser.id), editData); } catch {}
      setCurrentUser(u => ({ ...u, ...editData }));
      setEditMode(false);
      addToast("Profile updated! ✨", "success");
    };

    if (!profileUser) return <div className={`text-center py-12 ${mutedText}`}>User not found</div>;

    return (
      <div className="max-w-2xl mx-auto">
        <button onClick={() => setPage("home")} className={`flex items-center gap-2 ${mutedText} mb-4 hover:text-violet-400 transition-colors`}>
          <Icon name="arrow" size={18} /> Back
        </button>
        <div className={`${cardBg} border rounded-2xl p-4 sm:p-6 mb-4 ${isSuperAdmin ? "border-violet-500/30" : ""}`}>
          {isSuperAdmin && (
            <div style={{ background: "linear-gradient(90deg,rgba(124,58,237,0.15),rgba(217,70,239,0.1))", borderBottom: "1px solid rgba(168,85,247,0.2)" }}
              className="rounded-xl px-4 py-2 mb-4 flex items-center gap-2">
              <Icon name="crown" size={14} className="text-violet-400" />
              <span className="text-xs text-violet-400 font-semibold">Founder & Main Admin of BUDDYS social</span>
            </div>
          )}
          <div className="flex items-start gap-4 flex-wrap">
            <div className="relative">
              <Avatar user={profileUser} size={80} />
              {isSuperAdmin && (
                <div style={{ position: "absolute", bottom: -4, right: -4, width: 22, height: 22, borderRadius: "50%", background: "linear-gradient(135deg,#7c3aed,#d946ef)", display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #13131f" }}>
                  <Icon name="crown" size={10} className="text-white" />
                </div>
              )}
              {isOwnProfile && !isSuperAdmin && (
                <label className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-violet-600 flex items-center justify-center cursor-pointer border-2 border-[#13131f]">
                  <Icon name="camera" size={12} className="text-white" />
                  <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    const base64 = await fileToBase64(file);
                    try { await updateDoc(doc(db, "users", currentUser.id), { avatar: base64 }); } catch {}
                    setCurrentUser(u => ({ ...u, avatar: base64 }));
                    addToast("Profile photo updated! 📸", "success");
                  }} />
                </label>
              )}
              {isOwnProfile && !isSuperAdmin && profileUser?.avatar && (
                <button onClick={async () => {
                  try { await updateDoc(doc(db, "users", currentUser.id), { avatar: null }); } catch {}
                  setCurrentUser(u => ({ ...u, avatar: null }));
                  addToast("Profile photo removed", "info");
                }} className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-red-400 hover:text-red-300 whitespace-nowrap bg-black/60 px-2 py-0.5 rounded-full transition-colors">Remove photo</button>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-black">{profileUser?.name}</h2>
                <UserRoleTag user={profileUser} />
              </div>
              <p className={`text-sm ${mutedText}`}>@{profileUser?.username}</p>
              {!isSuperAdmin && !isOwnProfile && <OnlineStatus user={profileUser} size="sm" />}
              {!editMode && <p className={`text-sm ${secondaryText} mt-2`}>{profileUser?.bio || "No bio yet"}</p>}
              {editMode && (
                <div className="mt-2 space-y-2">
                  <input className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-sm outline-none focus:border-violet-500`}
                    value={editData.username} onChange={e => setEditData(d => ({ ...d, username: e.target.value }))} placeholder="Username" />
                  <textarea className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-sm outline-none focus:border-violet-500 resize-none`}
                    value={editData.bio} onChange={e => setEditData(d => ({ ...d, bio: e.target.value }))} rows={2} placeholder="Bio" />
                </div>
              )}
            </div>
          </div>
          <div className={`flex gap-4 sm:gap-6 mt-6 pt-4 border-t ${darkMode ? "border-white/5" : "border-gray-100"} flex-wrap`}>
            <div className="text-center">
              <p className="font-black">{userPosts.length}</p>
              <p className={`text-xs ${mutedText}`}>Posts</p>
            </div>
            <div className="ml-auto">
              {isOwnProfile ? (
                editMode ? (
                  <div className="flex gap-2">
                    <button onClick={() => setEditMode(false)} className={`px-4 py-2 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>Cancel</button>
                    <button onClick={saveProfile} className="px-4 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">Save</button>
                  </div>
                ) : (
                  <button onClick={() => setEditMode(true)} className={`px-4 py-2 rounded-xl text-sm font-medium ${darkMode ? "bg-white/5 hover:bg-white/10" : "bg-gray-100 hover:bg-gray-200"} transition-colors`}>Edit Profile</button>
                )
              ) : (
                isSuperAdmin ? (
                  <span className="px-4 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white opacity-80">👑 Main Admin</span>
                ) : (
                  <button onClick={() => { setActiveChat(userId); setPage("chat"); }} className="px-4 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white">Message</button>
                )
              )}
            </div>
          </div>
          {profileUser?.interests?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {profileUser.interests.map(i => (
                <span key={i} className={`text-xs px-2.5 py-1 rounded-full ${darkMode ? "bg-white/5 text-white/60" : "bg-gray-100 text-gray-500"}`}>{i}</span>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-0">
          {userPosts.length === 0 ? (
            <div className={`${cardBg} border rounded-2xl p-12 text-center`}>
              <Icon name="grid" size={32} className={`${mutedText} mx-auto mb-3`} />
              <p className={mutedText}>No posts yet</p>
            </div>
          ) : userPosts.map(post => <PostCard key={post.id} post={post} />)}
        </div>
      </div>
    );
  };

  // ---- STORIES BAR ----
  const StoriesBar = () => {
    const [showAddStory, setShowAddStory] = useState(false);
    const [storyPreview, setStoryPreview] = useState(null);
    const [storyText, setStoryText] = useState("");
    const isBanned = currentUser?.banned;
    const activeStories = stories.filter(s => Date.now() - s.ts < 86400000);
    const storyAuthorIds = [...new Set(activeStories.map(s => s.authorId))];

    const handleStoryFile = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) { addToast("Only images for stories", "error"); return; }
      const base64 = await fileToBase64(file);
      setStoryPreview(base64);
    };

    return (
      <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
        <div className="flex gap-3 overflow-x-auto pb-1" style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
          <div className={`flex-shrink-0 flex flex-col items-center gap-1 cursor-pointer ${isBanned ? "opacity-40 pointer-events-none" : ""}`} onClick={() => !isBanned && setShowAddStory(true)}>
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 border-2 border-dashed border-violet-500/50 flex items-center justify-center">
              <Icon name="plus" size={20} className="text-violet-400" />
            </div>
            <span className={`text-xs ${mutedText} whitespace-nowrap`}>Your Story</span>
          </div>
          {storyAuthorIds.map(uid => {
            const user = getUser(uid);
            if (!user) return null;
            const isAdminStory = uid === "admin";
            const authorStoryCount = activeStories.filter(s => s.authorId === uid).length;
            return (
              <div key={uid} className="flex-shrink-0 flex flex-col items-center gap-1 cursor-pointer" onClick={() => setViewingStory(uid)}>
                <div className="relative">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full" style={{ background: isAdminStory ? "linear-gradient(135deg,#7c3aed,#a855f7,#d946ef)" : "linear-gradient(135deg,#7c3aed,#d946ef)", padding: 2 }}>
                    <div className="w-full h-full rounded-full border-2 overflow-hidden" style={{ borderColor: darkMode ? "#13131f" : "#fff" }}>
                      <Avatar user={user} size={60} />
                    </div>
                  </div>
                  {authorStoryCount > 1 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-violet-500 rounded-full text-white text-xs font-bold flex items-center justify-center border-2 border-[#13131f]">{authorStoryCount}</span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <span className={`text-xs ${mutedText} max-w-[60px] truncate`}>{user?.name?.split(" ")[0]}</span>
                  {isAdminStory && <Icon name="crown" size={9} className="text-violet-400" />}
                </div>
              </div>
            );
          })}
        </div>
        {showAddStory && (
          <div className={`mt-4 pt-4 border-t ${darkMode ? "border-white/5" : "border-gray-100"}`}>
            <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed ${darkMode ? "border-white/20 hover:border-violet-500/60 text-white/50" : "border-gray-300 hover:border-violet-400 text-gray-400"} cursor-pointer transition-colors mb-2`}>
              <Icon name="upload" size={18} />
              <span className="text-sm">{storyPreview ? "Change image" : "Upload story image"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleStoryFile} />
            </label>
            {storyPreview && (
              <div className="w-full bg-black rounded-xl mb-2 flex items-center justify-center" style={{ maxHeight: "300px" }}>
                <img src={storyPreview} alt="preview" style={{ maxHeight: "300px", maxWidth: "100%", objectFit: "contain" }} className="rounded-xl" />
              </div>
            )}
            <input className={`w-full ${inputBg} border rounded-xl px-3 py-2 text-sm mb-2 outline-none focus:border-violet-500`}
              placeholder="Story caption (optional)..." value={storyText} onChange={e => setStoryText(e.target.value)} />
            <div className="flex gap-2">
              <button onClick={() => { setShowAddStory(false); setStoryPreview(null); setStoryText(""); }}
                className={`flex-1 py-2 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>Cancel</button>
              <button onClick={async () => {
                if (storyPreview) { await addStory(storyPreview, storyText); setStoryPreview(null); setStoryText(""); setShowAddStory(false); }
                else addToast("Please select an image", "error");
              }} className="flex-1 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">Share Story</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ---- MEDIA PICKER ----
  const MediaPicker = ({ value, onChange }) => {
    const handleFile = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const isVideo = file.type.startsWith("video/");
      const isImage = file.type.startsWith("image/");
      if (!isVideo && !isImage) { addToast("Only images or videos allowed", "error"); return; }
      if (file.size > 50 * 1024 * 1024) { addToast("File too large (max 50 MB)", "error"); return; }
      const base64 = await fileToBase64(file);
      onChange({ mediaFile: file, mediaPreview: base64, mediaType: isVideo ? "video" : "image" });
    };
    return (
      <div>
        <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed ${darkMode ? "border-white/20 hover:border-violet-500/60 text-white/50" : "border-gray-300 hover:border-violet-400 text-gray-400"} cursor-pointer transition-colors`}>
          <Icon name={value?.mediaType === "video" ? "video" : "image"} size={18} />
          <span className="text-sm">{value?.mediaPreview ? "Change file" : "Upload photo or video"}</span>
          <input type="file" accept="image/*,video/*" className="hidden" onChange={handleFile} />
        </label>
        {value?.mediaPreview && value?.mediaType === "image" && (
          <div className="relative mt-2 bg-black rounded-xl flex items-center justify-center" style={{ maxHeight: "300px" }}>
            <img src={value.mediaPreview} alt="preview" className="rounded-xl" style={{ maxHeight: "300px", maxWidth: "100%", objectFit: "contain" }} />
            <button onClick={() => onChange({ mediaFile: null, mediaPreview: null, mediaType: null })}
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center">
              <Icon name="close" size={14} className="text-white" />
            </button>
          </div>
        )}
        {value?.mediaPreview && value?.mediaType === "video" && (
          <div className="relative mt-2">
            <video src={value.mediaPreview} controls className="w-full rounded-xl" style={{ maxHeight: "300px" }} />
            <button onClick={() => onChange({ mediaFile: null, mediaPreview: null, mediaType: null })}
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center">
              <Icon name="close" size={14} className="text-white" />
            </button>
          </div>
        )}
      </div>
    );
  };

  // ---- CHAT VIEW ----
  const ChatView = () => {
    const [msgInput, setMsgInput] = useState("");
    const messagesEndRef = useRef(null);
    const chatUser = getUser(activeChat);
    const chatMessages = getChatMessages(currentUser.id, activeChat);
    const isBanned = currentUser?.banned;

    useEffect(() => { markChatRead(activeChat); }, [activeChat]); // eslint-disable-line
    useEffect(() => { if (messagesEndRef.current) messagesEndRef.current.scrollIntoView({ behavior: "smooth" }); }, [chatMessages]);

    return (
      <div className="flex flex-col" style={{ height: "calc(100vh - 8rem)" }}>
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => { setPage("messages"); setActiveChat(null); }} className={mutedText}><Icon name="arrow" size={20} /></button>
          <Avatar user={chatUser} size={40} />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-bold">{chatUser?.name}</p>
              <UserRoleTag user={chatUser} />
            </div>
            <OnlineStatus user={chatUser} />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {chatMessages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full">
              <Avatar user={chatUser} size={60} className="mb-3" />
              <p className="font-semibold">{chatUser?.name}</p>
              <p className={`text-sm ${mutedText}`}>Start a conversation</p>
            </div>
          )}
          {chatMessages.map(msg => {
            const isOwn = msg.senderId === currentUser?.id;
            return (
              <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"} gap-2`}>
                {!isOwn && <Avatar user={chatUser} size={28} />}
                <div className={`max-w-[75%] sm:max-w-xs px-4 py-2.5 rounded-2xl text-sm break-words ${isOwn ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white rounded-br-sm" : darkMode ? "bg-white/10 rounded-bl-sm" : "bg-gray-100 rounded-bl-sm"}`}>
                  {msg.text}
                  <p className={`text-xs mt-1 ${isOwn ? "text-white/60" : mutedText}`}>{timeAgo(msg.ts)}</p>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        {!isBanned ? (
          <div className={`flex items-center gap-2 mt-4 ${inputBg} border rounded-2xl px-4 py-2`}>
            <input className="flex-1 bg-transparent text-sm outline-none min-w-0" placeholder="Type a message..."
              value={msgInput} onChange={e => setMsgInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && msgInput.trim()) { sendMessage(activeChat, msgInput); setMsgInput(""); } }} />
            <button onClick={() => { if (msgInput.trim()) { sendMessage(activeChat, msgInput); setMsgInput(""); } }}
              className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center flex-shrink-0">
              <Icon name="send" size={14} className="text-white" />
            </button>
          </div>
        ) : (
          <div className="mt-4 p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-center">
            <p className="text-red-400 text-sm">Messaging disabled — account banned</p>
          </div>
        )}
      </div>
    );
  };

  // ---- GROUPS VIEW ----
  const GroupsView = () => {
    const myGroups = groups.filter(g => g.members?.includes(currentUser?.id));

    // ---- GROUP CHAT ----
    const GroupChat = ({ group }) => {
      const [msgInput, setMsgInput] = useState("");
      const [showEmojiPicker, setShowEmojiPicker] = useState(false);
      const [stickerFile, setStickerFile] = useState(null);
      const messagesEndRef = useRef(null);
      const isGroupAdmin = group.admins?.includes(currentUser?.id);
      const isBanned = currentUser?.banned;
      const canSend = !group.settings?.lockChat || isGroupAdmin;

      const EMOJIS = ["😀","😂","😍","🥰","😎","🤩","😭","😤","🥺","😱","🎉","🔥","💯","❤️","🙌","👍","👏","💪","🤝","✨","🚀","💫","🌟","🎊","🎁","🍕","🎵","🎮","⚽","🏆"];

      useEffect(() => { if (messagesEndRef.current) messagesEndRef.current.scrollIntoView({ behavior: "smooth" }); }, [group.messages]);

      const handleStickerUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) { addToast("Only images as stickers", "error"); return; }
        const base64 = await fileToBase64(file);
        await sendGroupMessage(group.id, base64, "sticker");
      };

      const onlineMembers = group.members?.filter(uid => {
        const u = getUser(uid);
        return u?.online === true;
      }) || [];

      return (
        <div className="flex flex-col" style={{ height: "calc(100vh - 8rem)" }}>
          {/* Header */}
          <div className="flex items-center gap-3 mb-3 pb-3 border-b border-white/5">
            <button onClick={() => setGroupPage("list")} className={mutedText}><Icon name="arrow" size={20} /></button>
            <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0" style={{ background: "linear-gradient(135deg,#7c3aed,#d946ef)" }}>
              {group.image ? <img src={group.image} alt={group.name} className="w-full h-full object-cover" /> : (
                <div className="w-full h-full flex items-center justify-center">
                  <Icon name="group" size={18} className="text-white" />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold truncate">{group.name}</p>
              <p className={`text-xs ${mutedText}`}>{group.members?.length || 0} members · <span className="text-emerald-400">{onlineMembers.length} online</span></p>
            </div>
            <button onClick={() => setGroupPage("info")} className={`${mutedText} hover:text-violet-400 transition-colors`}>
              <Icon name="info" size={20} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {(!group.messages || group.messages.length === 0) && (
              <div className="flex flex-col items-center justify-center h-full">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 flex items-center justify-center mb-3">
                  <Icon name="group" size={28} className="text-violet-400" />
                </div>
                <p className="font-semibold">{group.name}</p>
                <p className={`text-sm ${mutedText}`}>Start the conversation!</p>
              </div>
            )}
            {(group.messages || []).map(msg => {
              const sender = getUser(msg.senderId);
              const isOwn = msg.senderId === currentUser?.id;
              if (msg.type === "sticker") {
                return (
                  <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"} gap-2 items-end`}>
                    {!isOwn && <Avatar user={sender} size={24} />}
                    <div className="flex flex-col items-end gap-1">
                      {!isOwn && <p className={`text-xs ${mutedText} ml-1`}>{sender?.name}</p>}
                      <img src={msg.text} alt="sticker" className="rounded-2xl" style={{ maxWidth: 120, maxHeight: 120, objectFit: "contain" }} />
                      <p className={`text-xs ${mutedText}`}>{timeAgo(msg.ts)}</p>
                    </div>
                  </div>
                );
              }
              return (
                <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"} gap-2 items-end`}>
                  {!isOwn && <Avatar user={sender} size={24} />}
                  <div className="flex flex-col items-end gap-0.5" style={{ maxWidth: "75%" }}>
                    {!isOwn && <p className={`text-xs ${mutedText} ml-1`}>{sender?.name}</p>}
                    <div className={`px-4 py-2.5 rounded-2xl text-sm break-words ${isOwn ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white rounded-br-sm" : darkMode ? "bg-white/10 rounded-bl-sm" : "bg-gray-100 rounded-bl-sm"}`}>
                      {msg.text}
                    </div>
                    <p className={`text-xs ${mutedText}`}>{timeAgo(msg.ts)}</p>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Emoji picker */}
          {showEmojiPicker && (
            <div className={`${cardBg} border rounded-2xl p-3 mb-2`}>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {EMOJIS.map(emoji => (
                  <button key={emoji} onClick={() => { sendGroupMessage(group.id, emoji); setShowEmojiPicker(false); }}
                    className="text-xl hover:scale-125 transition-transform">
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input bar */}
          {!isBanned && canSend ? (
            <div className={`flex items-center gap-2 mt-2 ${inputBg} border rounded-2xl px-3 py-2`}>
              <button onClick={() => setShowEmojiPicker(s => !s)} className={`${mutedText} hover:text-violet-400 flex-shrink-0`}>
                <Icon name="smile" size={20} />
              </button>
              <label className={`${mutedText} hover:text-violet-400 flex-shrink-0 cursor-pointer`}>
                <Icon name="sticker" size={20} />
                <input type="file" accept="image/*" className="hidden" onChange={handleStickerUpload} />
              </label>
              <input className="flex-1 bg-transparent text-sm outline-none min-w-0" placeholder="Message..."
                value={msgInput} onChange={e => setMsgInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && msgInput.trim()) { sendGroupMessage(group.id, msgInput); setMsgInput(""); } }} />
              <button onClick={() => { if (msgInput.trim()) { sendGroupMessage(group.id, msgInput); setMsgInput(""); } }}
                className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center flex-shrink-0">
                <Icon name="send" size={14} className="text-white" />
              </button>
            </div>
          ) : (
            <div className="mt-2 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center">
              <p className="text-amber-400 text-sm">
                {isBanned ? "Messaging disabled — account banned" : "🔒 Chat locked — only admins can send messages"}
              </p>
            </div>
          )}
        </div>
      );
    };

    // ---- GROUP INFO ----
    const GroupInfo = ({ group }) => {
      const isGroupAdmin = group.admins?.includes(currentUser?.id);
      const isCreator = group.creatorId === currentUser?.id;
      const [editName, setEditName] = useState(group.name);
      const [editingName, setEditingName] = useState(false);
      const [showAddMember, setShowAddMember] = useState(false);
      const settings = group.settings || {};

      const onlineMembers = group.members?.filter(uid => {
        const u = getUser(uid);
        return u?.online === true;
      }) || [];

      const canEditName = isGroupAdmin && !settings.lockNameChange;
      const canEditImage = isGroupAdmin && !settings.lockImageChange;

      const allUsers = [...users.map(u => u), superAdminProfile].filter(u => !group.members?.includes(u.id));

      return (
        <div className="overflow-y-auto" style={{ maxHeight: "calc(100vh - 8rem)" }}>
          <div className="flex items-center gap-3 mb-4">
            <button onClick={() => setGroupPage("chat")} className={mutedText}><Icon name="arrow" size={20} /></button>
            <h2 className="font-black text-lg">Group Info</h2>
          </div>

          {/* Group image + name */}
          <div className={`${cardBg} border rounded-2xl p-5 mb-4`}>
            <div className="flex flex-col items-center gap-3">
              <div className="relative">
                <div className="w-20 h-20 rounded-full overflow-hidden" style={{ background: "linear-gradient(135deg,#7c3aed,#d946ef)" }}>
                  {group.image ? <img src={group.image} alt={group.name} className="w-full h-full object-cover" /> : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Icon name="group" size={32} className="text-white" />
                    </div>
                  )}
                </div>
                {canEditImage && (
                  <label className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-violet-600 flex items-center justify-center cursor-pointer border-2 border-[#13131f]">
                    <Icon name="camera" size={12} className="text-white" />
                    <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                      const file = e.target.files[0]; if (!file) return;
                      const b64 = await fileToBase64(file);
                      await updateGroupInfo(group.id, { image: b64 });
                    }} />
                  </label>
                )}
                {isGroupAdmin && group.image && (
                  <button onClick={() => updateGroupInfo(group.id, { image: null })}
                    className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-red-400 bg-black/60 px-2 py-0.5 rounded-full whitespace-nowrap">
                    Remove
                  </button>
                )}
              </div>
              <div className="mt-2 text-center">
                {editingName ? (
                  <div className="flex gap-2 items-center">
                    <input className={`${inputBg} border rounded-xl px-3 py-2 text-sm outline-none focus:border-violet-500 font-black`}
                      value={editName} onChange={e => setEditName(e.target.value)} />
                    <button onClick={async () => { await updateGroupInfo(group.id, { name: editName }); setEditingName(false); }}
                      className="px-3 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">Save</button>
                    <button onClick={() => setEditingName(false)} className={`px-3 py-2 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>✕</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 justify-center">
                    <h3 className="font-black text-xl">{group.name}</h3>
                    {canEditName && <button onClick={() => setEditingName(true)} className={mutedText}><Icon name="edit" size={16} /></button>}
                  </div>
                )}
                <p className={`text-sm ${mutedText} mt-1`}>{group.members?.length} members · <span className="text-emerald-400">{onlineMembers.length} online now</span></p>
              </div>
            </div>
          </div>

          {/* Online now */}
          {onlineMembers.length > 0 && (
            <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
              <h4 className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-3`}>Online Now ({onlineMembers.length})</h4>
              <div className="flex flex-wrap gap-2">
                {onlineMembers.map(uid => {
                  const u = getUser(uid);
                  if (!u) return null;
                  return (
                    <div key={uid} className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-xs text-emerald-400 font-medium">{u.name?.split(" ")[0]}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Group settings (admin only) */}
          {isGroupAdmin && (
            <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
              <h4 className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-3`}>Group Settings</h4>
              <div className="space-y-3">
                {[
                  { key: "lockChat", label: "Lock chat", desc: "Only admins can send messages" },
                  { key: "lockAddMember", label: "Lock add member", desc: "Only admins can add members" },
                  { key: "lockNameChange", label: "Lock name change", desc: "Only admins can change name" },
                  { key: "lockImageChange", label: "Lock image change", desc: "Only admins can change image" },
                ].map(ctrl => {
                  const isOn = settings[ctrl.key];
                  return (
                    <div key={ctrl.key} className={`flex items-center justify-between p-3 rounded-xl ${darkMode ? "bg-white/3" : "bg-gray-50"}`}>
                      <div>
                        <p className="font-medium text-sm">{ctrl.label}</p>
                        <p className={`text-xs ${mutedText}`}>{ctrl.desc}</p>
                      </div>
                      <button onClick={() => updateGroupSettings(group.id, { ...settings, [ctrl.key]: !isOn })}
                        className={`relative w-11 h-6 rounded-full transition-all duration-300 flex-shrink-0 ${isOn ? "bg-violet-500" : darkMode ? "bg-white/20" : "bg-gray-300"}`} style={{ minWidth: 44 }}>
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all duration-300 ${isOn ? "right-1" : "left-1"}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Members */}
          <div className={`${cardBg} border rounded-2xl p-4 mb-4`}>
            <div className="flex items-center justify-between mb-3">
              <h4 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>Members ({group.members?.length})</h4>
              {(!settings.lockAddMember || isGroupAdmin) && (
                <button onClick={() => setShowAddMember(s => !s)} className={`text-xs px-3 py-1.5 rounded-lg font-medium bg-violet-500/20 text-violet-400 hover:bg-violet-500/30 flex items-center gap-1`}>
                  <Icon name="userPlus" size={12} /> Add
                </button>
              )}
            </div>

            {showAddMember && allUsers.length > 0 && (
              <div className={`mb-3 p-3 rounded-xl ${darkMode ? "bg-white/3" : "bg-gray-50"} space-y-2 max-h-48 overflow-y-auto`}>
                {allUsers.map(u => (
                  <div key={u.id} className="flex items-center gap-2">
                    <Avatar user={u} size={32} />
                    <p className="text-sm flex-1 font-medium">{u.name}</p>
                    <button onClick={() => addGroupMember(group.id, u.id)}
                      className="text-xs px-3 py-1 rounded-lg bg-violet-500/20 text-violet-400 hover:bg-violet-500/30">Add</button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              {group.members?.map(uid => {
                const u = getUser(uid);
                if (!u) return null;
                const isAdmin = group.admins?.includes(uid);
                const isCreatorUser = group.creatorId === uid;
                return (
                  <div key={uid} className={`flex items-center gap-3 p-2 rounded-xl ${darkMode ? "hover:bg-white/3" : "hover:bg-gray-50"}`}>
                    <div className="relative flex-shrink-0">
                      <Avatar user={u} size={36} />
                      <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#13131f] ${u.online ? "bg-emerald-400" : "bg-gray-500"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-semibold truncate">{u.name}</p>
                        {isCreatorUser && <span className="text-xs px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-400">Creator</span>}
                        {isAdmin && !isCreatorUser && <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400">Admin</span>}
                        <UserRoleTag user={u} />
                      </div>
                    </div>
                    {isGroupAdmin && uid !== currentUser?.id && uid !== group.creatorId && (
                      <div className="flex gap-1">
                        <button onClick={() => promoteGroupAdmin(group.id, uid)}
                          className={`text-xs px-2 py-1 rounded-lg ${isAdmin ? "bg-amber-500/20 text-amber-400 hover:bg-amber-500/30" : "bg-blue-500/20 text-blue-400 hover:bg-blue-500/30"}`}>
                          {isAdmin ? "Demote" : "Admin"}
                        </button>
                        <button onClick={() => removeGroupMember(group.id, uid)}
                          className="text-xs px-2 py-1 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2 mb-6">
            {!isCreator && (
              <button onClick={() => leaveGroup(group.id)}
                className={`w-full py-3 rounded-xl text-sm font-semibold text-amber-400 ${darkMode ? "bg-amber-500/10 hover:bg-amber-500/20" : "bg-amber-50 hover:bg-amber-100"} flex items-center justify-center gap-2`}>
                <Icon name="logout" size={16} /> Leave Group
              </button>
            )}
            {isCreator && (
              <button onClick={() => { if (window.confirm("Delete this group?")) deleteGroup(group.id); }}
                className={`w-full py-3 rounded-xl text-sm font-semibold text-red-400 ${darkMode ? "bg-red-500/10 hover:bg-red-500/20" : "bg-red-50 hover:bg-red-100"} flex items-center justify-center gap-2`}>
                <Icon name="trash" size={16} /> Delete Group
              </button>
            )}
          </div>
        </div>
      );
    };

    // ---- GROUP LIST ----
    if (groupPage === "list") {
      return (
        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-black">Groups</h2>
            <button onClick={() => setShowCreateGroup(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-bold hover:from-violet-500 hover:to-fuchsia-500 transition-all">
              <Icon name="plus" size={16} /> New Group
            </button>
          </div>

          {showCreateGroup && (
            <div className={`${cardBg} border rounded-2xl p-5 mb-4`}>
              <h3 className="font-bold mb-4">Create New Group</h3>
              <div className="mb-3">
                <label className={`block text-xs ${mutedText} mb-1`}>Group Name *</label>
                <input className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500`}
                  placeholder="Enter group name..." value={groupCreateData.name} onChange={e => setGroupCreateData(d => ({ ...d, name: e.target.value }))} />
              </div>
              <div className="mb-3">
                <label className={`block text-xs ${mutedText} mb-1`}>Group Image (optional)</label>
                <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed ${darkMode ? "border-white/20 hover:border-violet-500/60 text-white/50" : "border-gray-300 hover:border-violet-400 text-gray-400"} cursor-pointer transition-colors text-sm`}>
                  <Icon name="image" size={16} />
                  {groupCreateData.image ? "Change image" : "Upload group image"}
                  <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                    const file = e.target.files[0]; if (!file) return;
                    const b64 = await fileToBase64(file);
                    setGroupCreateData(d => ({ ...d, image: b64 }));
                  }} />
                </label>
                {groupCreateData.image && (
                  <div className="relative mt-2 w-20 h-20">
                    <img src={groupCreateData.image} alt="group" className="w-20 h-20 rounded-full object-cover" />
                    <button onClick={() => setGroupCreateData(d => ({ ...d, image: null }))}
                      className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
                      <Icon name="close" size={10} className="text-white" />
                    </button>
                  </div>
                )}
              </div>
              <div className="mb-4">
                <label className={`block text-xs ${mutedText} mb-2`}>Add Members</label>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {[...users.filter(u => u.id !== currentUser?.id), superAdminProfile].map(u => (
                    <button key={u.id} onClick={() => setGroupCreateData(d => ({
                      ...d, members: d.members.includes(u.id) ? d.members.filter(id => id !== u.id) : [...d.members, u.id]
                    }))} className={`w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors ${groupCreateData.members.includes(u.id) ? "bg-violet-500/10 border border-violet-500/30" : darkMode ? "hover:bg-white/5" : "hover:bg-gray-50"}`}>
                      <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${groupCreateData.members.includes(u.id) ? "bg-violet-500 border-violet-500" : darkMode ? "border-white/20" : "border-gray-300"}`}>
                        {groupCreateData.members.includes(u.id) && <Icon name="check" size={12} className="text-white" />}
                      </div>
                      <Avatar user={u} size={32} />
                      <div>
                        <p className="text-sm font-semibold">{u.name}</p>
                        <p className={`text-xs ${mutedText}`}>@{u.username}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setShowCreateGroup(false); setGroupCreateData({ name: "", image: null, members: [] }); }}
                  className={`flex-1 py-2.5 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>Cancel</button>
                <button onClick={createGroup}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all">
                  Create Group 🎉
                </button>
              </div>
            </div>
          )}

          {myGroups.length === 0 && !showCreateGroup ? (
            <div className={`${cardBg} border rounded-2xl p-16 text-center`}>
              <Icon name="group" size={40} className={`${mutedText} mx-auto mb-3`} />
              <p className="font-semibold mb-1">No groups yet</p>
              <p className={`text-sm ${mutedText} mb-4`}>Create a group to chat with friends!</p>
              <button onClick={() => setShowCreateGroup(true)}
                className="px-5 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">
                Create Group
              </button>
            </div>
          ) : (
            <div className={`${cardBg} border rounded-2xl overflow-hidden`}>
              {myGroups.map((group, i) => {
                const lastMsg = (group.messages || []).slice(-1)[0];
                const lastSender = lastMsg ? getUser(lastMsg.senderId) : null;
                const onlineCount = group.members?.filter(uid => getUser(uid)?.online).length || 0;
                return (
                  <button key={group.id} onClick={() => { setActiveGroup(group); setGroupPage("chat"); }}
                    className={`w-full flex items-center gap-3 p-4 hover:bg-white/3 transition-colors text-left ${i > 0 ? `border-t ${darkMode ? "border-white/5" : "border-gray-100"}` : ""}`}>
                    <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0" style={{ background: "linear-gradient(135deg,#7c3aed,#d946ef)" }}>
                      {group.image ? <img src={group.image} alt={group.name} className="w-full h-full object-cover" /> : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Icon name="group" size={20} className="text-white" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold truncate">{group.name}</p>
                      </div>
                      <p className={`text-xs ${mutedText} truncate`}>
                        {lastMsg ? `${lastSender?.name?.split(" ")[0] || "?"}: ${lastMsg.type === "sticker" ? "🖼️ Sticker" : lastMsg.text}` : `${group.members?.length} members`}
                      </p>
                      {onlineCount > 0 && <span className="text-xs text-emerald-400">{onlineCount} online</span>}
                    </div>
                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      {lastMsg && <span className={`text-xs ${mutedText}`}>{timeAgo(lastMsg.ts)}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (groupPage === "chat" && activeGroup) {
      const liveGroup = groups.find(g => g.id === activeGroup.id) || activeGroup;
      return <GroupChat group={liveGroup} />;
    }

    if (groupPage === "info" && activeGroup) {
      const liveGroup = groups.find(g => g.id === activeGroup.id) || activeGroup;
      return <GroupInfo group={liveGroup} />;
    }

    return null;
  };

  const SubAdminUsersPanel = () => (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <h2 className="text-xl font-black flex-1">Users</h2>
        <div className="flex items-center gap-1.5 text-xs text-violet-400 bg-violet-500/10 px-3 py-1 rounded-full">
          <Icon name="shield" size={12} /> Admin Panel
        </div>
      </div>
      <div className="space-y-3">
        <div className={`${cardBg} border border-violet-500/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4`}>
          <Avatar user={superAdminProfile} size={48} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{superAdminProfile.name}</p>
              <MainAdminTag />
            </div>
            <p className={`text-xs ${mutedText}`}>@{superAdminProfile.username} · Founder</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-violet-400 bg-violet-500/10 px-3 py-1.5 rounded-lg">
            <Icon name="lock" size={12} /> Protected
          </div>
        </div>
        {users.map(user => (
          <div key={user.id} className={`${cardBg} border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4`}>
            <div className="relative flex-shrink-0">
              <Avatar user={user} size={48} />
              <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#13131f] ${user.online ? "bg-emerald-400" : "bg-gray-500"}`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{user.name}</p>
                <UserRoleTag user={user} />
                {user.banned && <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 font-medium">Banned</span>}
              </div>
              <p className={`text-xs ${mutedText}`}>@{user.username}</p>
              <OnlineStatus user={user} />
            </div>
            <button onClick={() => subAdminBanUser(user.id)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors flex-shrink-0 ${user.banned ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30" : "bg-red-500/20 text-red-400 hover:bg-red-500/30"}`}>
              {user.banned ? "Unban" : "Ban"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const navItems = [
    { id: "home", icon: "home", label: "Home" },
    { id: "search", icon: "search", label: "Search" },
    { id: "create", icon: "plus", label: "Create" },
    { id: "groups", icon: "group", label: "Groups" },
    { id: "messages", icon: "msg", label: "Messages", badge: unreadMsgCount },
    { id: "saved", icon: "bookmark", label: "Saved" },
    { id: "profile", icon: "user", label: "Profile" },
    ...(canBanUsers ? [{ id: "subAdminUsers", icon: "users", label: "Users" }] : []),
  ];

  const BanBanner = () => currentUser?.banned ? (
    <div className="mx-3 sm:mx-4 mt-4 mb-2 p-3 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center gap-3">
      <Icon name="ban" size={18} className="text-red-400 flex-shrink-0" />
      <p className="text-red-400 text-sm font-medium">Your account is banned. Contact admin@buddys.app</p>
    </div>
  ) : null;

  return (
    <div className={`min-h-screen ${bg} flex`}>
      <Toast toasts={toasts} />
      {showCannotBanAdmin && <CannotBanAdminPopup onClose={() => setShowCannotBanAdmin(false)} />}
      {viewingStory && <StoryViewer />}

      {/* Desktop Sidebar */}
      <aside className={`${cardBg} border-r w-56 xl:w-64 flex-shrink-0 flex-col hidden lg:flex fixed h-full z-40`}>
        <div className="p-4 xl:p-6">
          <h1 className="text-2xl font-black bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">BUDDYS</h1>
        </div>
        <nav className="flex-1 px-2 xl:px-3 space-y-1 overflow-y-auto">
          {navItems.map(item => (
            <button key={item.id} onClick={() => { setPage(item.id); if (item.id !== "messages") setActiveChat(null); if (item.id !== "groups") { setGroupPage("list"); } }}
              className={`w-full flex items-center gap-3 px-3 xl:px-4 py-3 rounded-xl font-medium transition-all ${page === item.id ? "bg-gradient-to-r from-violet-600/20 to-fuchsia-600/20 text-violet-400" : `${mutedText} hover:bg-white/5`}`}>
              <div className="relative flex-shrink-0">
                <Icon name={item.icon} size={20} />
                {item.badge > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-xs flex items-center justify-center leading-none">{item.badge > 9 ? "9+" : item.badge}</span>
                )}
              </div>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </nav>
        <div className={`p-3 xl:p-4 border-t ${darkMode ? "border-white/5" : "border-gray-100"}`}>
          <div className="flex items-center gap-3 mb-3">
            <Avatar user={currentUser} size={36} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 flex-wrap">
                <p className="text-sm font-semibold truncate">{currentUser?.name}</p>
                {isSubAdmin && <AdminTag />}
              </div>
              <p className={`text-xs ${mutedText} truncate`}>@{currentUser?.username}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setDarkMode(d => !d)} className={`flex-1 py-2 rounded-xl text-xs font-medium ${darkMode ? "bg-white/5 hover:bg-white/10" : "bg-gray-100 hover:bg-gray-200"} flex items-center justify-center gap-1 transition-colors`}>
              <Icon name={darkMode ? "sun" : "moon"} size={14} />
              {darkMode ? "Light" : "Dark"}
            </button>
            <button onClick={handleLogout} className="flex-1 py-2 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 flex items-center justify-center gap-1 transition-colors">
              <Icon name="logout" size={14} />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 lg:ml-56 xl:ml-64 pb-20 lg:pb-4 min-h-screen overflow-x-hidden">
        <BanBanner />
        <div className="max-w-2xl mx-auto px-3 sm:px-4 py-4">

          {page === "home" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-black">Home</h2>
                {!currentUser?.banned && (
                  <button onClick={() => setShowCreatePost(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white text-sm font-semibold hover:from-violet-500 hover:to-fuchsia-500 transition-all">
                    <Icon name="plus" size={16} /> Post
                  </button>
                )}
              </div>
              <StoriesBar />
              {showCreatePost && !currentUser?.banned && (
                <div className={`${cardBg} border rounded-2xl p-4 sm:p-5 mb-4`}>
                  <div className="flex gap-3 mb-3">
                    <Avatar user={currentUser} size={40} />
                    <textarea className={`flex-1 ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 resize-none`}
                      placeholder={`What's on your mind, ${currentUser?.name?.split(" ")[0]}?`} rows={3}
                      value={newPost.text} onChange={e => setNewPost(d => ({ ...d, text: e.target.value }))} />
                  </div>
                  <div className="mb-3">
                    <MediaPicker value={newPost} onChange={(media) => setNewPost(d => ({ ...d, ...media }))} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => { setShowCreatePost(false); setNewPost({ text: "", mediaFile: null, mediaPreview: null, mediaType: null }); }} className={`px-4 py-2 rounded-xl text-sm ${darkMode ? "bg-white/5" : "bg-gray-100"}`}>Cancel</button>
                    <button onClick={createPost} className="px-5 py-2 rounded-xl text-sm bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white font-semibold">Share Post</button>
                  </div>
                </div>
              )}
              {posts.length === 0 ? (
                <div className={`${cardBg} border rounded-2xl p-12 sm:p-16 text-center`}>
                  <Icon name="home" size={40} className={`${mutedText} mx-auto mb-3`} />
                  <p className="font-semibold mb-1">No posts yet</p>
                  <p className={`text-sm ${mutedText}`}>Be the first to share something!</p>
                </div>
              ) : posts.map(post => <PostCard key={post.id} post={post} />)}
            </div>
          )}

          {page === "search" && (
            <div>
              <h2 className="text-xl font-black mb-6">Search</h2>
              <div className={`flex items-center gap-3 ${inputBg} border rounded-2xl px-4 py-3 mb-6`}>
                <Icon name="search" size={18} className={mutedText} />
                <input className="flex-1 bg-transparent outline-none text-sm min-w-0" placeholder="Search users..."
                  value={searchQuery} onChange={e => setSearchQuery(e.target.value)} autoFocus />
                {searchQuery && <button onClick={() => setSearchQuery("")}><Icon name="close" size={16} className={mutedText} /></button>}
              </div>
              {searchQuery.length > 1 ? (
                searchResults.length > 0 ? (
                  <div className={`${cardBg} border rounded-2xl overflow-hidden`}>
                    {searchResults.map((user, i) => (
                      <button key={user.id} onClick={() => { setViewingProfile(user.id); setPage("userProfile"); }}
                        className={`w-full flex items-center gap-3 p-4 hover:bg-white/3 transition-colors ${i > 0 ? `border-t ${darkMode ? "border-white/5" : "border-gray-100"}` : ""} text-left`}>
                        <div className="relative flex-shrink-0">
                          <Avatar user={user} size={44} />
                          <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#13131f] ${user.online ? "bg-emerald-400" : "bg-gray-500"}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold">{user.name}</p>
                            <UserRoleTag user={user} />
                          </div>
                          <OnlineStatus user={user} />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={`${cardBg} border rounded-2xl p-12 text-center`}>
                    <Icon name="search" size={32} className={`${mutedText} mx-auto mb-3`} />
                    <p className={mutedText}>No users found for "{searchQuery}"</p>
                  </div>
                )
              ) : (
                <div>
                  <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText} mb-3`}>All Users</h3>
                  <div className={`${cardBg} border rounded-2xl overflow-hidden`}>
                    <div className={`flex items-center gap-3 p-4 border-b ${darkMode ? "border-white/5" : "border-gray-100"}`} style={{ background: "linear-gradient(90deg,rgba(124,58,237,0.08),transparent)" }}>
                      <button onClick={() => { setViewingProfile("admin"); setPage("userProfile"); }}>
                        <Avatar user={superAdminProfile} size={44} />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button onClick={() => { setViewingProfile("admin"); setPage("userProfile"); }} className="font-semibold hover:underline text-left">{superAdminProfile.name}</button>
                          <MainAdminTag />
                        </div>
                        <p className={`text-xs ${mutedText}`}>@{superAdminProfile.username} · Founder</p>
                      </div>
                      <div className="text-xs text-violet-400 font-semibold flex-shrink-0">👑</div>
                    </div>
                    {users.filter(u => u.id !== currentUser?.id).map((user, i) => (
                      <div key={user.id} className={`flex items-center gap-3 p-4 ${i > 0 ? `border-t ${darkMode ? "border-white/5" : "border-gray-100"}` : ""}`}>
                        <button onClick={() => { setViewingProfile(user.id); setPage("userProfile"); }}>
                          <div className="relative flex-shrink-0">
                            <Avatar user={user} size={44} />
                            <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#13131f] ${user.online ? "bg-emerald-400" : "bg-gray-500"}`} />
                          </div>
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button onClick={() => { setViewingProfile(user.id); setPage("userProfile"); }} className="font-semibold hover:underline text-left">{user.name}</button>
                            <UserRoleTag user={user} />
                          </div>
                          <OnlineStatus user={user} />
                        </div>
                        <button onClick={() => { setActiveChat(user.id); setPage("chat"); }}
                          className="text-xs px-4 py-1.5 rounded-full font-semibold bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white flex-shrink-0">
                          Message
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {page === "notifications" && (
            <div>
              <h2 className="text-xl font-black mb-6">Notifications</h2>
              <div className={`${cardBg} border rounded-2xl p-16 text-center`}>
                <Icon name="bell" size={40} className={`${mutedText} mx-auto mb-3`} />
                <p className={mutedText}>No notifications yet</p>
              </div>
            </div>
          )}

          {page === "messages" && !activeChat && (
            <div>
              <h2 className="text-xl font-black mb-6">Messages</h2>
              <div className={`${cardBg} border rounded-2xl overflow-hidden`}>
                {(() => {
                  const adminMsgs = getChatMessages(currentUser.id, "admin");
                  const lastAdminMsg = adminMsgs[adminMsgs.length - 1];
                  const adminUnread = adminMsgs.filter(m => m.recipientId === currentUser.id && !m.read).length;
                  return (
                    <button onClick={() => { setActiveChat("admin"); setPage("chat"); }}
                      className={`w-full flex items-center gap-3 p-4 hover:bg-white/3 transition-colors text-left border-b ${darkMode ? "border-white/5" : "border-gray-100"}`}
                      style={{ background: "linear-gradient(90deg,rgba(124,58,237,0.06),transparent)" }}>
                      <div className="relative flex-shrink-0">
                        <Avatar user={superAdminProfile} size={52} />
                        <span className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-emerald-400 rounded-full border-2 border-[#13131f]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold">{superAdminProfile.name}</p>
                          <MainAdminTag />
                        </div>
                        <p className={`text-xs ${mutedText} truncate`}>{lastAdminMsg ? lastAdminMsg.text : "Message the founder!"}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        {lastAdminMsg && <span className={`text-xs ${mutedText}`}>{timeAgo(lastAdminMsg.ts)}</span>}
                        {adminUnread > 0 && <span className="w-5 h-5 bg-violet-500 rounded-full text-white text-xs flex items-center justify-center">{adminUnread}</span>}
                      </div>
                    </button>
                  );
                })()}
                {users.filter(u => u.id !== currentUser?.id).map((user, i) => {
                  const msgs = getChatMessages(currentUser.id, user.id);
                  const lastMsg = msgs[msgs.length - 1];
                  const unread = msgs.filter(m => m.recipientId === currentUser.id && !m.read).length;
                  return (
                    <button key={user.id} onClick={() => { setActiveChat(user.id); setPage("chat"); }}
                      className={`w-full flex items-center gap-3 p-4 hover:bg-white/3 transition-colors text-left ${i > 0 ? `border-t ${darkMode ? "border-white/5" : "border-gray-100"}` : ""}`}>
                      <div className="relative flex-shrink-0">
                        <Avatar user={user} size={52} />
                        <span className={`absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full border-2 border-[#13131f] ${user.online ? "bg-emerald-400" : "bg-gray-500"}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold">{user.name}</p>
                          <UserRoleTag user={user} />
                        </div>
                        <OnlineStatus user={user} />
                        {lastMsg && <p className={`text-xs ${mutedText} truncate`}>{lastMsg.text}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        {lastMsg && <span className={`text-xs ${mutedText}`}>{timeAgo(lastMsg.ts)}</span>}
                        {unread > 0 && <span className="w-5 h-5 bg-violet-500 rounded-full text-white text-xs flex items-center justify-center">{unread}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {page === "chat" && activeChat && <ChatView />}

          {page === "groups" && <GroupsView />}

          {page === "saved" && (
            <div>
              <h2 className="text-xl font-black mb-6">Saved Posts</h2>
              {(currentUser?.savedPosts || []).length === 0 ? (
                <div className={`${cardBg} border rounded-2xl p-16 text-center`}>
                  <Icon name="bookmark" size={40} className={`${mutedText} mx-auto mb-3`} />
                  <p className={mutedText}>No saved posts yet</p>
                </div>
              ) : posts.filter(p => currentUser?.savedPosts?.includes(p.id)).map(post => <PostCard key={post.id} post={post} />)}
            </div>
          )}

          {page === "profile" && <UserProfileView userId={currentUser?.id} />}
          {page === "userProfile" && viewingProfile && <UserProfileView userId={viewingProfile} />}

          {page === "create" && (
            <div>
              <h2 className="text-xl font-black mb-6">Create Post</h2>
              {currentUser?.banned ? (
                <div className={`${cardBg} border border-red-500/30 rounded-2xl p-12 text-center`}>
                  <Icon name="ban" size={40} className="text-red-400 mx-auto mb-3" />
                  <p className="font-semibold text-red-400 mb-1">Account Banned</p>
                  <p className={`text-sm ${mutedText}`}>You cannot create posts while banned</p>
                </div>
              ) : (
                <div className={`${cardBg} border rounded-2xl p-4 sm:p-6`}>
                  <div className="flex gap-3 mb-4">
                    <Avatar user={currentUser} size={48} />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold">{currentUser?.name}</p>
                        {isSubAdmin && <AdminTag />}
                      </div>
                      <p className={`text-xs ${mutedText}`}>@{currentUser?.username}</p>
                    </div>
                  </div>
                  <textarea className={`w-full ${inputBg} border rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 resize-none mb-3`}
                    placeholder="What's on your mind?" rows={5} value={newPost.text} onChange={e => setNewPost(d => ({ ...d, text: e.target.value }))} />
                  <div className={`border ${darkMode ? "border-white/5" : "border-gray-100"} rounded-xl p-4 mb-4`}>
                    <MediaPicker value={newPost} onChange={(media) => setNewPost(d => ({ ...d, ...media }))} />
                  </div>
                  <button onClick={() => { createPost(); setPage("home"); }}
                    className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 transition-all active:scale-95">
                    Share Post
                  </button>
                </div>
              )}
            </div>
          )}

          {page === "subAdminUsers" && canBanUsers && <SubAdminUsersPanel />}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <div className={`lg:hidden fixed bottom-0 left-0 right-0 ${cardBg} border-t z-40`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex">
          {navItems.filter(i => ["home", "search", "create", "groups", "messages", "profile", ...(canBanUsers ? ["subAdminUsers"] : [])].includes(i.id)).map(item => (
            <button key={item.id} onClick={() => { setPage(item.id); if (item.id !== "messages") setActiveChat(null); if (item.id !== "groups") setGroupPage("list"); }}
              className={`flex-1 py-2 flex flex-col items-center gap-0.5 transition-colors relative ${page === item.id ? "text-violet-400" : mutedText}`}>
              {item.id === "create" ? (
                <div className="w-10 h-10 -mt-5 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-violet-500/30">
                  <Icon name="plus" size={20} className="text-white" />
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Icon name={item.icon} size={22} />
                    {item.badge > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-xs flex items-center justify-center leading-none">{item.badge > 9 ? "9+" : item.badge}</span>
                    )}
                  </div>
                  <span className="text-xs">{item.label}</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}