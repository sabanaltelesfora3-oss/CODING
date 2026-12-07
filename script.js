 
// ==========================================
// PINKSYNC - COMPLETE JAVASCRIPT
// ==========================================

// 1. SUPABASE CONNECTION
const SUPABASE_URL = "https://seogezdylialiqgnwqjy.supabase.co";
const SUPABASE_KEY = "sb_publishable_A3mAZl1nwStCcWtOXMXi8Q_nz4hipgF";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

// 2. HELPER FUNCTIONS
const $ = (id) => document.getElementById(id);

const showMessage = (id, message, type = "error") => {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.className = `message ${type}`;
};

const escapeHTML = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);

const showEmpty = (container, message) => {
  if (container) {
    container.innerHTML =
      `<div class="empty-state">${escapeHTML(message)}</div>`;
  }
};

const setLoading = (button, loading, originalText = "Submit") => {
  if (!button) return;
  button.disabled = loading;
  button.textContent = loading ? "Please wait..." : originalText;
};

// 3. GLOBAL USER INFORMATION
let currentUser = null;
let currentProfile = null;

// 4. LOGIN AND SIGNUP TABS
$("loginTab")?.addEventListener("click", () => {
  $("loginForm")?.classList.remove("hidden");
  $("signupForm")?.classList.add("hidden");
  showMessage("authMessage", "");
});

$("signupTab")?.addEventListener("click", () => {
  $("signupForm")?.classList.remove("hidden");
  $("loginForm")?.classList.add("hidden");
  showMessage("authMessage", "");
});

// 5. SHOW OFFICER SIGNUP FIELDS
$("signupRole")?.addEventListener("change", () => {
  const isOfficer = $("signupRole").value === "officer";

  $("officerFields")?.classList.toggle("hidden", !isOfficer);

  if ($("signupOrganization")) {
    $("signupOrganization").required = isOfficer;
  }

  if ($("signupPosition")) {
    $("signupPosition").required = isOfficer;
  }
});

// 6. SIGN UP
$("signupForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = $("signupForm").querySelector(
    'button[type="submit"]'
  );

  const fullName = $("signupName").value.trim();
  const email = $("signupEmail").value.trim();
  const password = $("signupPassword").value;
  const requestedRole = $("signupRole").value;
  const organization = $("signupOrganization")?.value || "";
  const position = $("signupPosition")?.value || "";

  if (requestedRole === "officer" && (!organization || !position)) {
    showMessage("authMessage", "Please complete your officer details.");
    return;
  }

  setLoading(button, true, "Create Account");

  try {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          requested_role: requestedRole,
          organization,
          position
        }
      }
    });

    if (error) throw error;

    if (!data.session) {
      showMessage(
        "authMessage",
        "Account created! Check your email to verify your account before logging in.",
        "success"
      );
      return;
    }

    await startApp(data.user);

  } catch (error) {
    showMessage("authMessage", error.message);
  } finally {
    setLoading(button, false, "Create Account");
  }
});

// 7. LOGIN
$("loginForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const button = $("loginForm").querySelector(
    'button[type="submit"]'
  );

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  setLoading(button, true, "Login");

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await startApp(data.user);

  } catch (error) {
    showMessage("authMessage", error.message);
  } finally {
    setLoading(button, false, "Login");
  }
});

// 8. LOAD USER PROFILE AND START APP
async function startApp(user) {
  currentUser = user;

  try {
    let { data: profile, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    if (!profile) {
      const { data: newProfile, error: insertError } = await db
        .from("profiles")
        .insert({
          id: user.id,
          full_name: user.user_metadata.full_name || user.email,
          role: "student",
          organization: null
        })
        .select()
        .single();

      if (insertError) throw insertError;
      profile = newProfile;
    }

    currentProfile = profile;

    // Submit an officer request if the user signed up as an officer.
    if (user.user_metadata.requested_role === "officer") {
      await createOfficerRequest(user);
    }

    $("authSection")?.classList.add("hidden");
    $("appSection")?.classList.remove("hidden");

    if ($("userName")) {
      $("userName").textContent = profile.full_name || user.email;
    }

    if ($("userRole")) {
      $("userRole").textContent = profile.role;
    }

    $("officerNavigation")?.classList.toggle(
      "hidden",
      profile.role !== "officer"
    );

    $("approverNavigation")?.classList.toggle(
      "hidden",
      profile.role !== "approver"
    );

    document.querySelectorAll("[data-page]").forEach((button) => {
      const page = button.dataset.page;

      button.classList.toggle(
        "hidden",
        (page === "createEventPage" || page === "chatsPage") &&
        profile.role !== "officer"
      );

      button.classList.toggle(
        "hidden",
        (page === "approvalsPage" || page === "eventApprovalsPage") &&
        profile.role !== "approver"
      );
    });

    showPage("dashboardPage");
    await loadDashboard();

  } catch (error) {
    console.error("START APP ERROR:", error);
    showMessage("authMessage", error.message);
  }
}

// 9. CREATE OFFICER REQUEST
async function createOfficerRequest(user) {
  const { data: existing, error: searchError } = await db
    .from("officer_requests")
    .select("id, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (searchError) throw searchError;
  if (existing) return;

  const { error } = await db
    .from("officer_requests")
    .insert({
      user_id: user.id,
      organization: user.user_metadata.organization,
      position: user.user_metadata.position,
      status: "pending"
    });

  if (error) throw error;
}

// 10. PAGE NAVIGATION
function showPage(pageId) {
  document.querySelectorAll(".page").forEach((page) => {
    page.classList.add("hidden");
  });

  $(pageId)?.classList.remove("hidden");

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageId
    );
  });

  if (pageId === "dashboardPage") loadDashboard();
  if (pageId === "calendarPage") loadCalendar();
  if (pageId === "chatsPage") loadMessages();
  if (pageId === "suggestionsPage") loadSuggestions();
  if (pageId === "approvalsPage") loadOfficerRequests();
  if (pageId === "eventApprovalsPage") loadPendingEvents();
}

document.querySelectorAll("[data-page]").forEach((button) => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// 11. DASHBOARD
async function loadDashboard() {
  if (!currentUser) return;

  const { data: events, error } = await db
    .from("events")
    .select("*")
    .eq("status", "approved")
    .order("event_date", { ascending: true });

  if (error) {
    console.error(error);
    return;
  }

  if ($("eventCount")) {
    $("eventCount").textContent = events.length;
  }

  const { count, error: suggestionError } = await db
    .from("suggestions")
    .select("*", { count: "exact", head: true });

  if (!suggestionError && $("suggestionCount")) {
    $("suggestionCount").textContent = count || 0;
  }

  const container = $("dashboardEvents");
  if (!container) return;

  if (!events.length) {
    showEmpty(container, "No upcoming events yet.");
    return;
  }

  container.innerHTML = events.slice(0, 5).map((event) => `
    <div class="event-card">
      <h3>${escapeHTML(event.title)}</h3>
      <p>${escapeHTML(event.organization)}</p>
      <p>${escapeHTML(event.event_date)}</p>
      <p>${escapeHTML(event.event_time || "")}</p>
      <p>${escapeHTML(event.location || "")}</p>
    </div>
  `).join("");
}

// 12. EVENT CALENDAR
async function loadCalendar() {
  const container = $("calendarEvents");
  if (!container) return;

  let query = db
    .from("events")
    .select("*")
    .eq("status", "approved")
    .order("event_date", { ascending: true });

  const filter = $("calendarFilter")?.value;

  if (filter && filter !== "all") {
    query = query.eq("organization", filter);
  }

  const { data: events, error } = await query;

  if (error) {
    showEmpty(container, error.message);
    return;
  }

  if (!events.length) {
    showEmpty(container, "No events found.");
    return;
  }

  container.innerHTML = events.map((event) => `
    <div class="event-card">
      <h3>${escapeHTML(event.title)}</h3>
      <p>Organization: ${escapeHTML(event.organization)}</p>
      <p>Date: ${escapeHTML(event.event_date)}</p>
      <p>Time: ${escapeHTML(event.event_time || "Not specified")}</p>
      <p>Location: ${escapeHTML(event.location || "Not specified")}</p>
      <p>${escapeHTML(event.description || "")}</p>
    </div>
  `).join("");
}

$("calendarFilter")?.addEventListener("change", loadCalendar);

// 13. SUBMIT EVENT
$("eventForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (currentProfile?.role !== "officer") {
    showMessage("eventMessage", "Only approved officers can submit events.");
    return;
  }

  const button = $("eventForm").querySelector(
    'button[type="submit"]'
  );

  setLoading(button, true, "Submit Event");

  try {
    const { error } = await db.from("events").insert({
      title: $("eventTitle").value.trim(),
      organization: currentProfile.organization,
      event_date: $("eventDate").value,
      event_time: $("eventTime").value,
      location: $("eventLocation").value.trim(),
      description: $("eventDescription").value.trim(),
      created_by: currentUser.id,
      status: "pending"
    });

    if (error) throw error;

    showMessage(
      "eventMessage",
      "Event submitted for approval!",
      "success"
    );

    $("eventForm").reset();

  } catch (error) {
    showMessage("eventMessage", error.message);
  } finally {
    setLoading(button, false, "Submit Event");
  }
});

// 14. ORGANIZATION CHATS
async function loadMessages() {
  const container = $("chatMessages");
  if (!container) return;

  if (currentProfile?.role !== "officer") {
    showEmpty(container, "Only approved officers can access organization chats.");
    return;
  }

  const organization = currentProfile.organization;

  const { data: messages, error } = await db
    .from("messages")
    .select("*")
    .eq("organization", organization)
    .order("created_at", { ascending: true });

  if (error) {
    showEmpty(container, error.message);
    return;
  }

  if (!messages.length) {
    showEmpty(container, "No messages yet.");
    return;
  }

  container.innerHTML = messages.map((message) => `
    <div class="chat-message">
      <strong>${escapeHTML(message.full_name || "Officer")}</strong>
      <p>${escapeHTML(message.content)}</p>
      <small>${escapeHTML(message.created_at || "")}</small>
    </div>
  `).join("");

  container.scrollTop = container.scrollHeight;
}

$("chatForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (currentProfile?.role !== "officer") {
    showMessage("chatMessage", "Only approved officers can send messages.");
    return;
  }

  const content = $("chatInput").value.trim();
  if (!content) return;

  const { error } = await db.from("messages").insert({
    user_id: currentUser.id,
    organization: currentProfile.organization,
    content
  });

  if (error) {
    showMessage("chatMessage", error.message);
    return;
  }

  $("chatInput").value = "";
  await loadMessages();
});

// 15. STUDENT SUGGESTIONS
$("suggestionForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const content = $("suggestionText").value.trim();
  if (!content) return;

  const button = $("suggestionForm").querySelector(
    'button[type="submit"]'
  );

  setLoading(button, true, "Submit Suggestion");

  try {
    const { error } = await db.from("suggestions").insert({
      user_id: currentUser.id,
      content,
      status: "pending"
    });

    if (error) throw error;

    showMessage(
      "suggestionMessage",
      "Your suggestion has been submitted!",
      "success"
    );

    $("suggestionForm").reset();
    await loadSuggestions();

  } catch (error) {
    showMessage("suggestionMessage", error.message);
  } finally {
    setLoading(button, false, "Submit Suggestion");
  }
});

async function loadSuggestions() {
  const container = $("suggestionList");
  if (!container || !currentUser) return;

  const { data, error } = await db
    .from("suggestions")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    showEmpty(container, error.message);
    return;
  }

  if (!data.length) {
    showEmpty(container, "You haven't submitted any suggestions.");
    return;
  }

  container.innerHTML = data.map((suggestion) => `
    <div class="suggestion-card">
      <p>${escapeHTML(suggestion.content)}</p>
      <small>Status: ${escapeHTML(suggestion.status)}</small>
    </div>
  `).join("");
}

// 16. OFFICER REQUEST APPROVALS
async function loadOfficerRequests() {
  const container = $("officerRequests");
  if (!container) return;

  if (currentProfile?.role !== "approver") {
    showEmpty(container, "You do not have permission to view this page.");
    return;
  }

  const { data, error } = await db
    .from("officer_requests")
    .select("*")
    .eq("status", "pending");

  if (error) {
    showEmpty(container, error.message);
    return;
  }

  if (!data.length) {
    showEmpty(container, "No pending officer requests.");
    return;
  }

  container.innerHTML = data.map((request) => `
    <div class="approval-card">
      <p>Organization: ${escapeHTML(request.organization)}</p>
      <p>Position: ${escapeHTML(request.position)}</p>
      <button data-approve-officer="${escapeHTML(request.id)}">
        Approve
      </button>
      <button data-reject-officer="${escapeHTML(request.id)}">
        Reject
      </button>
    </div>
  `).join("");
}

$("officerRequests")?.addEventListener("click", async (event) => {
  const approveId = event.target.dataset.approveOfficer;
  const rejectId = event.target.dataset.rejectOfficer;

  if (approveId) {
    await reviewOfficer(approveId, "approved");
  }

  if (rejectId) {
    await reviewOfficer(rejectId, "rejected");
  }
});

async function reviewOfficer(requestId, decision) {
  if (currentProfile?.role !== "approver") return;

  const { error } = await db.rpc("review_officer_request", {
    request_id: requestId,
    decision
  });

  if (error) {
    alert(error.message);
    return;
  }

  alert(`Officer request ${decision}.`);
  await loadOfficerRequests();
}

// 17. EVENT APPROVALS
async function loadPendingEvents() {
  const container = $("pendingEvents");
  if (!container) return;

  if (currentProfile?.role !== "approver") {
    showEmpty(container, "You do not have permission to view this page.");
    return;
  }

  const { data, error } = await db
    .from("events")
    .select("*")
    .eq("status", "pending")
    .order("event_date", { ascending: true });

  if (error) {
    showEmpty(container, error.message);
    return;
  }

  if (!data.length) {
    showEmpty(container, "No pending events.");
    return;
  }

  container.innerHTML = data.map((event) => `
    <div class="approval-card">
      <h3>${escapeHTML(event.title)}</h3>
      <p>Organization: ${escapeHTML(event.organization)}</p>
      <p>Date: ${escapeHTML(event.event_date)}</p>
      <p>${escapeHTML(event.description || "")}</p>
      <button data-approve-event="${escapeHTML(event.id)}">
        Approve
      </button>
      <button data-reject-event="${escapeHTML(event.id)}">
        Reject
      </button>
    </div>
  `).join("");
}

$("pendingEvents")?.addEventListener("click", async (event) => {
  const approveId = event.target.dataset.approveEvent;
  const rejectId = event.target.dataset.rejectEvent;

  if (approveId) {
    await reviewEvent(approveId, "approved");
  }

  if (rejectId) {
    await reviewEvent(rejectId, "rejected");
  }
});

async function reviewEvent(eventId, decision) {
  if (currentProfile?.role !== "approver") return;

  const { error } = await db
    .from("events")
    .update({ status: decision })
    .eq("id", eventId)
    .eq("status", "pending");

  if (error) {
    alert(error.message);
    return;
  }

  alert(`Event ${decision}.`);
  await loadPendingEvents();
}

// 18. LOGOUT
$("logoutBtn")?.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  currentUser = null;
  currentProfile = null;

  $("appSection")?.classList.add("hidden");
  $("authSection")?.classList.remove("hidden");

  $("loginForm")?.reset();
  $("signupForm")?.reset();

  $("loginForm")?.classList.remove("hidden");
  $("signupForm")?.classList.add("hidden");
});

// 19. RESTORE LOGIN SESSION
async function restoreSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
    return;
  }

  if (data.session) {
    await startApp(data.session.user);
  }
}

// 20. AUTHENTICATION STATE LISTENER
db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;
    $("appSection")?.classList.add("hidden");
    $("authSection")?.classList.remove("hidden");
  }
});

// 21. START WEBSITE
restoreSession();
