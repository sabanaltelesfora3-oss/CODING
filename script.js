
// ==========================================
// PINKSYNC - SUPABASE CONNECTION
// ==========================================

const SUPABASE_URL = "https://seogezdylialiqgnwqjy.supabase.co";
const SUPABASE_KEY = "sb_publishable_A3mAZl1nwStCcWtOXMXi8Q_nz4hipgF";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// ==========================================
// GLOBAL VARIABLES
// ==========================================

let currentUser = null;
let currentProfile = null;
let chatSubscription = null;

const $ = (id) => document.getElementById(id);

const organizations = ["SSLG", "YES-O", "BKD"];

function showMessage(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatDate(date) {
  return new Date(date + "T00:00:00").toLocaleDateString(
    "en-PH",
    { year: "numeric", month: "long", day: "numeric" }
  );
}

function showEmpty(container, message) {
  $(container).innerHTML =
    `<div class="empty-state">${escapeHTML(message)}</div>`;
}

// ==========================================
// AUTHENTICATION TABS
// ==========================================

$("loginTab").addEventListener("click", () => {
  $("loginForm").classList.remove("hidden");
  $("signupForm").classList.add("hidden");

  $("loginTab").classList.add("active");
  $("signupTab").classList.remove("active");

  showMessage("authMessage", "");
});

$("signupTab").addEventListener("click", () => {
  $("signupForm").classList.remove("hidden");
  $("loginForm").classList.add("hidden");

  $("signupTab").classList.add("active");
  $("loginTab").classList.remove("active");

  showMessage("authMessage", "");
});

// Show officer fields only when officer is selected.

$("accountType").addEventListener("change", () => {
  $("officerFields").classList.toggle(
    "hidden",
    $("accountType").value !== "officer"
  );
});

// ==========================================
// SIGN UP
// ==========================================

$("signupForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;

  const accountType = $("accountType").value;
  const organization = $("organization").value;
  const position = $("position").value.trim();

  if (accountType === "officer" && !position) {
    showMessage("authMessage", "Please enter your officer position.");
    return;
  }

  showMessage("authMessage", "Creating your account...");

  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name,
        requested_account_type: accountType,
        requested_organization:
          accountType === "officer" ? organization : null,
        requested_position:
          accountType === "officer" ? position : null
      }
    }
  });

  if (error) {
    showMessage("authMessage", error.message);
    return;
  }

  if (!data.session) {
    showMessage(
      "authMessage",
      "Account created! Please verify your email, then log in. Your officer request will be submitted after your first login."
    );
    return;
  }

  await startApp(data.user);
});

// ==========================================
// LOGIN
// ==========================================

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  showMessage("authMessage", "Logging in...");

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    showMessage("authMessage", error.message);
    return;
  }

  await startApp(data.user);
});

// ==========================================
// CREATE OR LOAD STUDENT PROFILE
// ==========================================

async function ensureProfile(user) {
  const { data: existing, error } = await db
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;

  if (existing) return existing;

  const fullName =
    user.user_metadata?.full_name ||
    user.email.split("@")[0];

  const { data: profile, error: insertError } = await db
    .from("profiles")
    .insert({
      id: user.id,
      full_name: fullName,
      role: "student",
      organization: null
    })
    .select()
    .single();

  if (insertError) throw insertError;

  return profile;
}

// ==========================================
// SUBMIT OFFICER REQUEST AFTER FIRST LOGIN
// ==========================================

async function submitPendingOfficerRequest(user, profile) {
  const metadata = user.user_metadata || {};

  if (
    metadata.requested_account_type !== "officer" ||
    profile.role !== "student"
  ) {
    return;
  }

  const organization = metadata.requested_organization;
  const position = metadata.requested_position;

  if (!organizations.includes(organization) || !position) {
    return;
  }

  const { data: existing, error: checkError } = await db
    .from("officer_requests")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "pending")
    .maybeSingle();

  if (checkError) throw checkError;
  if (existing) return;

  const { error } = await db
    .from("officer_requests")
    .insert({
      user_id: user.id,
      organization,
      position,
      status: "pending"
    });

  if (error) throw error;
}

// ==========================================
// START WEBSITE
// ==========================================

async function startApp(user) {
  try {
    currentUser = user;

    currentProfile = await ensureProfile(user);

    await submitPendingOfficerRequest(user, currentProfile);

    $("authSection").classList.add("hidden");
    $("appSection").classList.remove("hidden");

    $("userName").textContent = currentProfile.full_name;

    const isOfficer = currentProfile.role === "officer";
    const isApprover = currentProfile.role === "approver";

    $("officerNavigation").classList.toggle(
      "hidden",
      !isOfficer && !isApprover
    );

    $("approverNavigation").classList.toggle(
      "hidden",
      !isApprover
    );

    showPage("dashboard");

  } catch (error) {
    showMessage("authMessage", error.message);
    $("authSection").classList.remove("hidden");
    $("appSection").classList.add("hidden");
  }
}

// ==========================================
// LOGOUT
// ==========================================

$("logoutBtn").addEventListener("click", async () => {
  if (chatSubscription) {
    await db.removeChannel(chatSubscription);
    chatSubscription = null;
  }

  await db.auth.signOut();

  currentUser = null;
  currentProfile = null;

  $("appSection").classList.add("hidden");
  $("authSection").classList.remove("hidden");

  showMessage("authMessage", "You have logged out.");
});

// ==========================================
// PAGE NAVIGATION
// ==========================================

const pages = {
  dashboard: "dashboardPage",
  calendar: "calendarPage",
  createEvent: "createEventPage",
  chats: "chatsPage",
  suggestions: "suggestionsPage",
  approvals: "approvalsPage",
  eventApprovals: "eventApprovalsPage"
};

function showPage(page) {
  if (!currentProfile) return;

  const pageId = pages[page];

  if (!pageId) return;

  const officerPages = ["createEvent", "chats"];
  const approverPages = ["approvals", "eventApprovals"];

  if (
    officerPages.includes(page) &&
    !["officer", "approver"].includes(currentProfile.role)
  ) {
    return;
  }

  if (
    approverPages.includes(page) &&
    currentProfile.role !== "approver"
  ) {
    return;
  }

  document.querySelectorAll(".page").forEach(section => {
    section.classList.add("hidden");
  });

  $(pageId).classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  if (page === "dashboard") loadDashboard();
  if (page === "calendar") loadCalendar();
  if (page === "suggestions") loadSuggestions();
  if (page === "chats") loadChat();
  if (page === "approvals") loadOfficerRequests();
  if (page === "eventApprovals") loadPendingEvents();
}

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// ==========================================
// LOAD EVENTS
// ==========================================

async function getApprovedEvents() {
  const { data, error } = await db
    .from("events")
    .select("*")
    .eq("status", "approved")
    .order("event_date", { ascending: true });

  if (error) throw error;

  return data || [];
}

function eventCard(item) {
  return `
    <article class="event-card">
      <h3>${escapeHTML(item.title)}</h3>
      <p><strong>Date:</strong> ${escapeHTML(formatDate(item.event_date))}</p>
      <p><strong>Time:</strong> ${escapeHTML(item.event_time || "Not specified")}</p>
      <p><strong>Location:</strong> ${escapeHTML(item.location || "Not specified")}</p>
      <p>${escapeHTML(item.description || "")}</p>
      <span class="event-tag">${escapeHTML(item.organization)}</span>
    </article>
  `;
}

// ==========================================
// DASHBOARD
// ==========================================

async function loadDashboard() {
  try {
    const events = await getApprovedEvents();

    $("eventCount").textContent = events.length;

    const { count, error } = await db
      .from("suggestions")
      .select("*", { count: "exact", head: true });

    if (error) throw error;

    $("suggestionCount").textContent = count || 0;

    const upcoming = events.filter(item =>
      item.event_date >= new Date().toISOString().slice(0, 10)
    );

    $("dashboardEvents").innerHTML = upcoming.length
      ? upcoming.map(eventCard).join("")
      : `<div class="empty-state">No upcoming events yet. Check back soon! 💗</div>`;

  } catch (error) {
    showEmpty("dashboardEvents", error.message);
  }
}

// ==========================================
// SCHOOL CALENDAR
// ==========================================

async function loadCalendar() {
  try {
    const events = await getApprovedEvents();
    const filter = $("calendarFilter").value;

    const filtered = filter === "all"
      ? events
      : events.filter(item => item.organization === filter);

    $("calendarEvents").innerHTML = filtered.length
      ? filtered.map(eventCard).join("")
      : `<div class="empty-state">No approved events found.</div>`;

  } catch (error) {
    showEmpty("calendarEvents", error.message);
  }
}

$("calendarFilter").addEventListener("change", loadCalendar);

// ==========================================
// CREATE EVENT
// ==========================================

$("eventForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  if (
    currentProfile.role !== "officer" ||
    !organizations.includes(currentProfile.organization)
  ) {
    showMessage("eventMessage", "Verified officer access is required.");
    return;
  }

  const title = $("eventTitle").value.trim();
  const date = $("eventDate").value;

  if (!title || !date) {
    showMessage("eventMessage", "Please complete the required fields.");
    return;
  }

  const { error } = await db
    .from("events")
    .insert({
      title,
      organization: currentProfile.organization,
      event_date: date,
      event_time: $("eventTime").value || null,
      location: $("eventLocation").value.trim(),
      description: $("eventDescription").value.trim(),
      created_by: currentUser.id,
      status: "pending"
    });

  if (error) {
    showMessage("eventMessage", error.message);
    return;
  }

  $("eventForm").reset();

  showMessage(
    "eventMessage",
    "Your event has been submitted for approval! 💗"
  );
});

// ==========================================
// STUDENT SUGGESTIONS
// ==========================================

$("suggestionForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const content = $("suggestionText").value.trim();

  if (!content) return;

  const { error } = await db
    .from("suggestions")
    .insert({
      user_id: currentUser.id,
      content,
      status: "new"
    });

  if (error) {
    showMessage("suggestionMessage", error.message);
    return;
  }

  $("suggestionForm").reset();

  showMessage(
    "suggestionMessage",
    "Your suggestion has been submitted. Thank you! 💗"
  );

  loadSuggestions();
  loadDashboard();
});

async function loadSuggestions() {
  const { data, error } = await db
    .from("suggestions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    showEmpty("suggestionList", error.message);
    return;
  }

  $("suggestionList").innerHTML = data.length
    ? data.map(item => `
        <article class="suggestion-card">
          <p>${escapeHTML(item.content)}</p>
          <span class="event-tag">${escapeHTML(item.status)}</span>
        </article>
      `).join("")
    : `<div class="empty-state">No suggestions yet. Be the first to share an idea!</div>`;
}

// ==========================================
// ORGANIZATION CHAT
// ==========================================

async function loadChat() {
  if (!["officer", "approver"].includes(currentProfile.role)) {
    return;
  }

  const organization = currentProfile.organization;

  if (!organizations.includes(organization)) return;

  $("chatOrganization").textContent = organization + " Chat";

  const { data, error } = await db
    .from("messages")
    .select("id, content, created_at, user_id")
    .eq("organization", organization)
    .order("created_at", { ascending: true });

  if (error) {
    showEmpty("chatMessages", error.message);
    return;
  }

  const userIds = [...new Set(data.map(message => message.user_id))];
  const names = {};

  if (userIds.length) {
    const { data: profiles } = await db
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds);

    (profiles || []).forEach(profile => {
      names[profile.id] = profile.full_name;
    });
  }

  $("chatMessages").innerHTML = data.length
    ? data.map(message => `
        <div class="chat-message">
          <small>${escapeHTML(names[message.user_id] || "Officer")}</small>
          ${escapeHTML(message.content)}
        </div>
      `).join("")
    : `<div class="empty-state">No messages yet. Start the conversation!</div>`;

  $("chatMessages").scrollTop = $("chatMessages").scrollHeight;

  if (!chatSubscription) {
    chatSubscription = db
      .channel("pink-sync-" + organization)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: "organization=eq." + organization
        },
        () => loadChat()
      )
      .subscribe();
  }
}

$("chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!["officer", "approver"].includes(currentProfile.role)) {
    return;
  }

  const content = $("chatInput").value.trim();

  if (!content) return;

  const { error } = await db
    .from("messages")
    .insert({
      user_id: currentUser.id,
      organization: currentProfile.organization,
      content
    });

  if (error) {
    alert(error.message);
    return;
  }

  $("chatInput").value = "";
  await loadChat();
});

// ==========================================
// APPROVER: OFFICER REQUESTS
// ==========================================

async function loadOfficerRequests() {
  if (currentProfile.role !== "approver") return;

  const { data, error } = await db
    .from("officer_requests")
    .select("*")
    .eq("organization", currentProfile.organization)
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) {
    showEmpty("officerRequests", error.message);
    return;
  }

  if (!data.length) {
    showEmpty("officerRequests", "No pending officer requests.");
    return;
  }

  const userIds = [...new Set(data.map(request => request.user_id))];
  const names = {};

  const { data: profiles } = await db
    .from("profiles")
    .select("id, full_name")
    .in("id", userIds);

  (profiles || []).forEach(profile => {
    names[profile.id] = profile.full_name;
  });

  $("officerRequests").innerHTML = data.map(request => `
    <article class="approval-card">
      <h3>${escapeHTML(names[request.user_id] || "Student")}</h3>
      <p>Organization: ${escapeHTML(request.organization)}</p>
      <p>Position: ${escapeHTML(request.position)}</p>
      <div class="approval-actions">
        <button class="approve-btn" data-request="${request.id}" data-user="${request.user_id}" data-decision="approved">Approve</button>
        <button class="reject-btn" data-request="${request.id}" data-user="${request.user_id}" data-decision="rejected">Reject</button>
      </div>
    </article>
  `).join("");
}

$("officerRequests").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-request]");
  if (!button) return;

  await reviewOfficerRequest(
    button.dataset.request,
    button.dataset.user,
    button.dataset.decision
  );
});

async function reviewOfficerRequest(requestId, userId, decision) {
  if (currentProfile.role !== "approver") return;

  if (!["approved", "rejected"].includes(decision)) return;

  if (decision === "approved") {
    const { error: profileError } = await db
      .from("profiles")
      .update({
        role: "officer",
        organization: currentProfile.organization
      })
      .eq("id", userId);

    if (profileError) {
      alert("Could not approve profile: " + profileError.message);
      return;
    }
  }

  const { error } = await db
    .from("officer_requests")
    .update({
      status: decision,
      reviewed_by: currentUser.id
    })
    .eq("id", requestId);

  if (error) {
    alert("Could not update request: " + error.message);
    return;
  }

  alert("Request " + decision + "!");
  await loadOfficerRequests();
});

// ==========================================
// APPROVER: EVENT APPROVALS
// ==========================================

async function loadPendingEvents() {
  if (currentProfile.role !== "approver") return;

  const { data, error } = await db
    .from("events")
    .select("*")
    .eq("organization", currentProfile.organization)
    .eq("status", "pending")
    .order("event_date", { ascending: true });

  if (error) {
    showEmpty("pendingEvents", error.message);
    return;
  }

  if (!data.length) {
    showEmpty("pendingEvents", "No events waiting for approval.");
    return;
  }

  $("pendingEvents").innerHTML = data.map(item => `
    <article class="approval-card">
      <h3>${escapeHTML(item.title)}</h3>
      <p>Date: ${escapeHTML(formatDate(item.event_date))}</p>
      <p>Location: ${escapeHTML(item.location || "Not specified")}</p>
      <p>${escapeHTML(item.description || "")}</p>
      <div class="approval-actions">
        <button class="approve-btn" data-event="${item.id}" data-decision="approved">Approve</button>
        <button class="reject-btn" data-event="${item.id}" data-decision="rejected">Reject</button>
      </div>
    </article>
  `).join("");
}

$("pendingEvents").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-event]");
  if (!button) return;

  await reviewEvent(
    button.dataset.event,
    button.dataset.decision
  );
});

async function reviewEvent(eventId, decision) {
  if (currentProfile.role !== "approver") return;

  if (!["approved", "rejected"].includes(decision)) return;

  const { error } = await db
    .from("events")
    .update({ status: decision })
    .eq("id", eventId);

  if (error) {
    alert(error.message);
    return;
  }

  alert("Event " + decision + "!");
  await loadPendingEvents();
}

// ==========================================
// INITIALIZE APP
// ==========================================

async function initializeApp() {
  if (
    SUPABASE_URL.includes("PASTE_") ||
    SUPABASE_KEY.includes("PASTE_")
  ) {
    showMessage(
      "authMessage",
      "Please add your Supabase Project URL and Publishable Key in script.js."
    );
    return;
  }

  const { data, error } = await db.auth.getSession();

  if (error) {
    showMessage("authMessage", error.message);
    return;
  }

  if (data.session) {
    await startApp(data.session.user);
  }
}

initializeApp();
