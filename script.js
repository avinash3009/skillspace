(() => {
  "use strict";

  const STORAGE_KEY = "skillspace-dashboard-v1";
  const SESSION_KEY = "skillspace-local-session";
  const FOCUS_SECONDS = 25 * 60;
  const BREAK_SECONDS = 5 * 60;
  const SKILL_COLORS = [
    { background: "#fff0e8", color: "#df8057" },
    { background: "#eaf0ff", color: "#5577d4" },
    { background: "#fff2dd", color: "#cb983d" },
    { background: "#e9f6ec", color: "#5b9d65" },
    { background: "#efeaff", color: "#8068ce" },
    { background: "#e8f5f5", color: "#4b9b9b" }
  ];
  const DEFAULT_SKILLS = [
    { id: "skill-java", name: "Java", category: "Development", progress: 0, color: 0 },
    { id: "skill-python", name: "Python", category: "Development", progress: 0, color: 1 },
    { id: "skill-html", name: "HTML", category: "Development", progress: 0, color: 2 },
    { id: "skill-css", name: "CSS", category: "Development", progress: 0, color: 3 },
    { id: "skill-javascript", name: "JavaScript", category: "Development", progress: 0, color: 4 },
    { id: "skill-sql", name: "SQL", category: "Data", progress: 0, color: 5 }
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const localDateKey = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  const dateFromKey = (key) => {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
  };
  const shiftDate = (date, days) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  };
  const makeId = () => `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  function createStarterState() {
    return {
      version: 4,
      skills: DEFAULT_SKILLS.map((skill) => ({ ...skill })),
      roadmap: [
        { id: "roadmap-1", title: "Complete Java fundamentals", skillId: "skill-java", done: false },
        { id: "roadmap-2", title: "Practice Python data structures", skillId: "skill-python", done: false },
        { id: "roadmap-3", title: "Build a responsive portfolio", skillId: "skill-html", done: false },
        { id: "roadmap-4", title: "Write your first SQL joins", skillId: "skill-sql", done: false }
      ],
      activity: {},
      theme: "light",
      userName: ""
    };
  }

  function isValidState(value) {
    return Boolean(
      value &&
      value.version === 4 &&
      Array.isArray(value.skills) &&
      Array.isArray(value.roadmap) &&
      value.activity &&
      typeof value.activity === "object" &&
      (value.theme === "light" || value.theme === "dark") &&
      typeof value.userName === "string" &&
      value.skills.every((skill) =>
        skill && typeof skill.id === "string" && typeof skill.name === "string" &&
        typeof skill.category === "string" && Number.isFinite(skill.progress) &&
        Number.isFinite(skill.color)
      ) &&
      value.roadmap.every((item) =>
        item && typeof item.id === "string" && typeof item.title === "string" &&
        typeof item.skillId === "string" && typeof item.done === "boolean"
      ) &&
      Object.values(value.activity).every((day) =>
        day && Number.isFinite(day.sessions) && Number.isFinite(day.minutes) &&
        day.sessions >= 0 && day.minutes >= 0
      )
    );
  }

  function migrateLegacyState(value) {
    if (!value || ![1, 2, 3, 4].includes(value.version) || !Array.isArray(value.skills) || !Array.isArray(value.roadmap)) return null;
    if (value.version === 4) return value;
    const oldStarterSkills = [
      { id: "skill-java", progress: 68 },
      { id: "skill-python", progress: 45 },
      { id: "skill-html", progress: 82 },
      { id: "skill-sql", progress: 32 }
    ];
    const oldStarterIds = new Set(oldStarterSkills.map((skill) => skill.id));
    const hasStarterProgress = oldStarterSkills.every((starter) =>
      value.skills.some((skill) => skill.id === starter.id && skill.progress === starter.progress)
    );
    const isStarterRoadmap = value.roadmap.length === 4 &&
      value.roadmap.every((item, index) => item.id === `roadmap-${index + 1}`) &&
      value.roadmap[0].done === true &&
      value.roadmap.slice(1).every((item) => item.done === false);
    const activityEntries = Object.values(value.activity || {});
    const isGeneratedActivity = activityEntries.length === 45 &&
      activityEntries.every((day) => day.sessions === 1) &&
      activityEntries.reduce((sum, day) => sum + day.minutes, 0) >= 2073 &&
      activityEntries.reduce((sum, day) => sum + day.minutes, 0) <= 2078;
    const isOldDemoState = hasStarterProgress && isStarterRoadmap && isGeneratedActivity;
    const priorSkills = value.skills.map((skill) => {
      if (isOldDemoState && oldStarterIds.has(skill.id)) return { ...skill, progress: 0 };
      if (skill.id === "skill-html" && skill.name === "HTML & CSS") return { ...skill, name: "HTML" };
      return skill;
    });
    const skillById = new Map(priorSkills.map((skill) => [skill.id, skill]));
    const skillList = [
      ...DEFAULT_SKILLS.map((starter) => skillById.get(starter.id) || { ...starter }),
      ...priorSkills.filter((skill) => !DEFAULT_SKILLS.some((starter) => starter.id === skill.id))
    ];
    return {
      ...value,
      version: 4,
      skills: skillList,
      roadmap: isOldDemoState ? value.roadmap.map((item) => ({ ...item, done: false })) : value.roadmap,
      activity: isOldDemoState ? {} : value.activity && typeof value.activity === "object" ? value.activity : {},
      theme: value.theme === "dark" ? "dark" : "light",
      userName: typeof value.userName === "string" ? value.userName : ""
    };
  }

  let state;
  let storageAvailable = true;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const migrated = migrateLegacyState(parsed);
      if (isValidState(migrated)) {
        state = migrated;
        if (JSON.stringify(state) !== saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } else if (isValidState(parsed)) {
        state = parsed;
      } else {
        console.error("Saved Skillspace data is invalid; loading starter data.");
        state = createStarterState();
      }
    } else {
      state = createStarterState();
    }
  } catch (error) {
    console.error("Could not read Skillspace data from browser storage.", error);
    storageAvailable = false;
    state = createStarterState();
  }

  const timer = { mode: "focus", running: false, remaining: FOCUS_SECONDS, deadline: 0, interval: null };
  let toastTimeout = 0;
  let editingSkillId = null;

  function saveState() {
    if (!storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      storageAvailable = false;
      console.error("Could not save Skillspace data to browser storage.", error);
      showToast("Your changes could not be saved in this browser.", true);
    }
  }

  function showToast(message, isError = false) {
    const toast = $("#toast");
    if (!toast) return;
    window.clearTimeout(toastTimeout);
    toast.textContent = message;
    toast.classList.toggle("toast-error", isError);
    toast.classList.add("show");
    toastTimeout = window.setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function getTotalMinutes() {
    return Object.values(state.activity).reduce((total, day) => total + day.minutes, 0);
  }

  function getStreak() {
    const today = localDateKey(new Date());
    const yesterday = localDateKey(shiftDate(new Date(), -1));
    let cursor = state.activity[today] ? new Date() : state.activity[yesterday] ? shiftDate(new Date(), -1) : null;
    if (!cursor) return 0;
    let streak = 0;
    while (state.activity[localDateKey(cursor)]) {
      streak += 1;
      cursor = shiftDate(cursor, -1);
    }
    return streak;
  }

  function updateTheme() {
    document.documentElement.dataset.theme = state.theme;
    const button = $("#theme-toggle");
    const isDark = state.theme === "dark";
    button.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} theme`);
    button.title = `Switch to ${isDark ? "light" : "dark"} theme`;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = isDark ? "#201b24" : "#fff7ee";
  }

  function updateProfile() {
    const name = state.userName.trim() || "My workspace";
    $("#profile-name").textContent = name;
    $("#profile-avatar").textContent = name === "My workspace" ? "S" : name.charAt(0).toUpperCase();
  }

  function showDashboard(isVisible) {
    $("#login-screen").hidden = isVisible;
    $("#app-shell").hidden = !isVisible;
    if (isVisible) {
      $("#login-message").textContent = "";
      updateProfile();
    } else {
      $("#login-name").value = state.userName || "";
      window.setTimeout(() => $("#login-name").focus(), 0);
    }
  }

  function renderStats() {
    const completed = state.roadmap.filter((item) => item.done).length;
    const total = state.roadmap.length;
    $("#stat-skills").textContent = state.skills.length;
    $("#skills-count").textContent = state.skills.length;
    $("#skill-nav-count").textContent = state.skills.length;
    $("#stat-hours").textContent = (getTotalMinutes() / 60).toFixed(1);
    $("#stat-goals").textContent = completed;
    $("#goal-progress-label").textContent = `${completed} of ${total} milestones`;
    $("#stat-streak").textContent = getStreak();
    $("#stat-skills-foot").textContent = `${state.skills.filter((skill) => skill.progress < 100).length} currently in progress`;
    const today = new Date();
    const mondayOffset = (today.getDay() + 6) % 7;
    const start = shiftDate(today, -mondayOffset);
    const studyDays = Array.from({ length: 7 }, (_, index) =>
      state.activity[localDateKey(shiftDate(start, index))] ? 1 : 0
    ).reduce((sum, active) => sum + active, 0);
    $("#streak-foot").textContent = `${studyDays} study day${studyDays === 1 ? "" : "s"} this week`;
  }

  function getSkillColor(skill) {
    const index = Number.isInteger(skill.color) ? ((skill.color % SKILL_COLORS.length) + SKILL_COLORS.length) % SKILL_COLORS.length : 0;
    return SKILL_COLORS[index];
  }

  function renderSkills() {
    const list = $("#skills-list");
    list.replaceChildren();
    if (!state.skills.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "Your next skill starts with one small step. Add one to get going.";
      list.append(empty);
    }
    state.skills.forEach((skill) => {
      const palette = getSkillColor(skill);
      const row = document.createElement("div");
      row.className = "skill-row";
      const nameWrap = document.createElement("div");
      nameWrap.className = "skill-name-wrap";
      const logo = document.createElement("span");
      logo.className = "skill-logo";
      logo.style.backgroundColor = palette.background;
      logo.style.color = palette.color;
      logo.textContent = skill.name.slice(0, 2).toUpperCase();
      const titleWrap = document.createElement("div");
      titleWrap.style.minWidth = "0";
      const title = document.createElement("button");
      title.type = "button";
      title.className = "skill-title skill-edit";
      title.textContent = skill.name;
      title.setAttribute("aria-label", `Edit ${skill.name} progress`);
      title.addEventListener("click", () => openSkillModal(skill.id));
      const category = document.createElement("span");
      category.className = "skill-category";
      category.textContent = skill.category;
      titleWrap.append(title, category);
      nameWrap.append(logo, titleWrap);

      const track = document.createElement("button");
      track.type = "button";
      track.className = "skill-progress-track skill-edit";
      track.setAttribute("aria-label", `Edit ${skill.name}, currently ${skill.progress}% complete`);
      track.title = "Click to update progress";
      const fill = document.createElement("span");
      fill.className = "skill-progress-fill";
      fill.style.width = `${Math.max(0, Math.min(100, skill.progress))}%`;
      fill.style.setProperty("--skill-color", palette.color);
      track.append(fill);
      track.addEventListener("click", () => openSkillModal(skill.id));

      const percent = document.createElement("button");
      percent.type = "button";
      percent.className = "skill-percent skill-edit";
      percent.textContent = `${skill.progress}%`;
      percent.setAttribute("aria-label", `Edit ${skill.name} progress, ${skill.progress}%`);
      percent.addEventListener("click", () => openSkillModal(skill.id));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "skill-delete";
      remove.setAttribute("aria-label", `Remove ${skill.name}`);
      remove.title = `Remove ${skill.name}`;
      remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15m-13 0 1 13h9l1-13M9 7V4h6v3m-4 4v5m3-5v5"/></svg>';
      remove.addEventListener("click", () => removeSkill(skill));
      row.append(nameWrap, track, percent, remove);
      list.append(row);
    });
    $("#skills-footer-label").textContent = state.skills.length ? "Keep showing up. You're doing great." : "A little progress adds up.";
  }

  function renderRoadmap() {
    const list = $("#roadmap-list");
    list.replaceChildren();
    if (!state.roadmap.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "Your roadmap is ready when you are. Add a milestone to begin.";
      list.append(empty);
    }
    state.roadmap.forEach((item, index) => {
      const skill = state.skills.find((entry) => entry.id === item.skillId);
      const row = document.createElement("div");
      row.className = `roadmap-item${item.done ? " done" : ""}`;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "milestone-check";
      toggle.setAttribute("aria-label", `${item.done ? "Mark incomplete" : "Complete"}: ${item.title}`);
      toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
      toggle.addEventListener("click", () => {
        item.done = !item.done;
        saveState();
        renderAll();
        showToast(item.done ? "Milestone completed. Nice work!" : "Milestone moved back to your roadmap.");
      });
      const copy = document.createElement("div");
      copy.className = "milestone-copy";
      const title = document.createElement("span");
      title.className = "milestone-title";
      title.textContent = item.title;
      const skillName = document.createElement("span");
      skillName.className = "milestone-skill";
      skillName.textContent = skill ? skill.name : "General";
      copy.append(title, skillName);
      const date = document.createElement("span");
      date.className = "milestone-date";
      date.textContent = item.done ? "Done" : index === 0 ? "Next up" : "In your plan";
      row.append(toggle, copy, date);
      list.append(row);
    });
    const completed = state.roadmap.filter((item) => item.done).length;
    const percent = state.roadmap.length ? Math.round((completed / state.roadmap.length) * 100) : 0;
    $("#roadmap-progress-fill").style.width = `${percent}%`;
    $("#roadmap-progress-label").textContent = `${percent}% complete`;
  }

  function renderAchievements() {
    const streak = getStreak();
    const totalMinutes = getTotalMinutes();
    const goals = state.roadmap.filter((item) => item.done).length;
    const achievements = [
      { icon: "01", title: "First session", description: "Log your first session", earned: totalMinutes > 0 },
      { icon: "02", title: "Three-day streak", description: "Reach a 3-day streak", earned: streak >= 3 },
      { icon: "03", title: "Milestone maker", description: "Complete 3 milestones", earned: goals >= 3 },
      { icon: "04", title: "Ten hours", description: "Learn for 10 hours", earned: totalMinutes >= 600 }
    ];
    const grid = $("#achievement-grid");
    grid.replaceChildren();
    achievements.forEach((achievement) => {
      const card = document.createElement("div");
      card.className = `achievement-card${achievement.earned ? "" : " locked"}`;
      const icon = document.createElement("span");
      icon.className = "achievement-icon";
      icon.textContent = achievement.icon;
      const title = document.createElement("strong");
      title.textContent = achievement.title;
      const description = document.createElement("span");
      description.textContent = achievement.earned ? "Unlocked!" : achievement.description;
      card.append(icon, title, description);
      grid.append(card);
    });
    $("#achievement-total").textContent = `${achievements.filter((item) => item.earned).length} / ${achievements.length} earned`;
  }

  function renderCalendar() {
    const select = $("#activity-year");
    const currentYear = new Date().getFullYear();
    const selectedYear = Number(select.value) || currentYear;
    const years = [currentYear, currentYear - 1];
    select.replaceChildren();
    years.forEach((year) => {
      const option = document.createElement("option");
      option.value = String(year);
      option.textContent = String(year);
      select.append(option);
    });
    select.value = String(years.includes(selectedYear) ? selectedYear : currentYear);
    const year = Number(select.value) || currentYear;
    const first = new Date(year, 0, 1);
    const last = new Date(year, 11, 31);
    const start = shiftDate(first, -((first.getDay() + 6) % 7));
    const end = shiftDate(last, 6 - ((last.getDay() + 6) % 7));
    const grid = $("#activity-grid");
    grid.replaceChildren();
    const monthLabels = $("#calendar-months");
    monthLabels.replaceChildren();
    for (let month = 0; month < 12; month += 1) {
      const label = document.createElement("span");
      label.textContent = new Date(year, month, 1).toLocaleDateString(undefined, { month: "short" });
      monthLabels.append(label);
    }
    let totalSessions = 0;
    for (let cursor = new Date(start); cursor <= end; cursor = shiftDate(cursor, 1)) {
      const inYear = cursor.getFullYear() === year;
      const key = localDateKey(cursor);
      const record = state.activity[key];
      if (inYear && record) totalSessions += record.sessions;
      const cell = document.createElement("span");
      if (!inYear) {
        cell.className = "activity-cell outside-year";
        cell.setAttribute("aria-hidden", "true");
      } else {
        const level = !record || !record.sessions ? 0 : record.sessions >= 4 ? 4 : record.sessions;
        cell.className = "activity-cell";
        cell.dataset.level = String(level);
        const description = record ? `${record.sessions} session${record.sessions === 1 ? "" : "s"}` : "No sessions";
        cell.title = `${cursor.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}: ${description}`;
        cell.setAttribute("aria-label", `${key}: ${description}`);
      }
      grid.append(cell);
    }
    $("#activity-total").textContent = totalSessions;
    grid.setAttribute("aria-label", `${totalSessions} learning sessions during ${year}`);
  }

  function renderAnalytics() {
    const isMonth = $("#analytics-period").value === "month";
    const today = new Date();
    const labels = [];
    const current = [];
    const previous = [];
    if (isMonth) {
      const year = today.getFullYear();
      const month = today.getMonth();
      const daysThisMonth = new Date(year, month + 1, 0).getDate();
      const daysLastMonth = new Date(year, month, 0).getDate();
      for (let week = 0; week < 5; week += 1) {
        labels.push(`W${week + 1}`);
        const startDay = week * 7 + 1;
        current.push(sumActivityRange(new Date(year, month, startDay), new Date(year, month, Math.min(startDay + 6, daysThisMonth))));
        previous.push(sumActivityRange(new Date(year, month - 1, startDay), new Date(year, month - 1, Math.min(startDay + 6, daysLastMonth))));
      }
    } else {
      const mondayOffset = (today.getDay() + 6) % 7;
      const startOfWeek = shiftDate(today, -mondayOffset);
      const previousStart = shiftDate(startOfWeek, -7);
      for (let day = 0; day < 7; day += 1) {
        const currentDate = shiftDate(startOfWeek, day);
        labels.push(currentDate.toLocaleDateString(undefined, { weekday: "short" }));
        current.push(sumActivityRange(currentDate, currentDate));
        const previousDate = shiftDate(previousStart, day);
        previous.push(sumActivityRange(previousDate, previousDate));
      }
    }
    const total = current.reduce((sum, minutes) => sum + minutes, 0);
    const priorTotal = previous.reduce((sum, minutes) => sum + minutes, 0);
    const change = priorTotal ? Math.round(((total - priorTotal) / priorTotal) * 100) : total ? 100 : 0;
    $("#chart-total").textContent = `${(total / 60).toFixed(1)}h`;
    $("#chart-change").textContent = `${change >= 0 ? "+" : ""}${change}%`;
    const chart = $("#bar-chart");
    chart.replaceChildren();
    const max = Math.max(60, ...current, ...previous);
    current.forEach((minutes, index) => {
      const group = document.createElement("div");
      group.className = "bar-group";
      const priorBar = document.createElement("span");
      priorBar.className = "bar previous";
      priorBar.style.height = `${Math.max(2, (previous[index] / max) * 100)}%`;
      priorBar.title = `Previous: ${(previous[index] / 60).toFixed(1)}h`;
      const currentBar = document.createElement("span");
      currentBar.className = "bar current";
      currentBar.style.height = `${Math.max(2, (minutes / max) * 100)}%`;
      currentBar.title = `Current: ${(minutes / 60).toFixed(1)}h`;
      const label = document.createElement("span");
      label.className = "bar-label";
      label.textContent = labels[index];
      group.append(priorBar, currentBar, label);
      chart.append(group);
    });
    const yLabels = $("#chart-y-labels");
    yLabels.replaceChildren();
    for (let tick = 5; tick >= 0; tick -= 1) {
      const label = document.createElement("span");
      label.textContent = tick === 0 ? "0" : `${((max * tick) / 5 / 60).toFixed(0)}h`;
      yLabels.append(label);
    }
    chart.style.backgroundSize = `100% 20%`;
  }

  function sumActivityRange(start, end) {
    let total = 0;
    for (let date = new Date(start); date <= end; date = shiftDate(date, 1)) {
      const record = state.activity[localDateKey(date)];
      if (record) total += record.minutes;
    }
    return total;
  }

  function renderDate() {
    const now = new Date();
    $("#today-label").textContent = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  function renderAll() {
    renderStats();
    renderSkills();
    renderRoadmap();
    renderCalendar();
    renderAnalytics();
    renderAchievements();
    updateProfile();
  }

  function openModal(id) {
    const modal = $(`#${id}`);
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    const input = $("input:not([type=range]), select", modal);
    if (input) window.setTimeout(() => input.focus(), 0);
  }

  function closeModals() {
    $$(".modal-backdrop").forEach((modal) => { modal.hidden = true; });
    document.body.style.overflow = "";
    editingSkillId = null;
    $("#skill-form").reset();
    $("#skill-modal-title").textContent = "Add a skill";
    $("#skill-form button[type=submit]").innerHTML = 'Add skill <span>→</span>';
    $("#skill-progress-value").textContent = "0%";
  }

  function openSkillModal(skillId = null) {
    editingSkillId = skillId;
    const form = $("#skill-form");
    form.reset();
    const skill = state.skills.find((entry) => entry.id === skillId);
    $("#skill-modal-title").textContent = skill ? "Update your progress" : "Add a skill";
    $("#skill-form button[type=submit]").innerHTML = skill ? 'Save changes <span>→</span>' : 'Add skill <span>→</span>';
    if (skill) {
      $("#skill-name").value = skill.name;
      $("#skill-category").value = skill.category;
      $("#skill-progress").value = String(skill.progress);
      $("#skill-progress-value").textContent = `${skill.progress}%`;
    }
    openModal("skill-modal");
  }

  function removeSkill(skill) {
    const shouldRemove = window.confirm(`Remove ${skill.name} and its roadmap milestones?`);
    if (!shouldRemove) return;
    state.skills = state.skills.filter((entry) => entry.id !== skill.id);
    state.roadmap = state.roadmap.filter((item) => item.skillId !== skill.id);
    saveState();
    renderAll();
    showToast(`${skill.name} removed.`);
  }

  function renderRoadmapSkillOptions() {
    const select = $("#roadmap-skill");
    const previous = select.value;
    select.replaceChildren();
    const general = document.createElement("option");
    general.value = "";
    general.textContent = "General learning";
    select.append(general);
    state.skills.forEach((skill) => {
      const option = document.createElement("option");
      option.value = skill.id;
      option.textContent = skill.name;
      select.append(option);
    });
    if (state.skills.some((skill) => skill.id === previous)) select.value = previous;
  }

  function addLearningSession(minutes) {
    const key = localDateKey(new Date());
    const record = state.activity[key] || { sessions: 0, minutes: 0 };
    record.sessions += 1;
    record.minutes += minutes;
    state.activity[key] = record;
    saveState();
    renderAll();
  }

  function updateTimerDisplay() {
    const minutes = Math.floor(timer.remaining / 60);
    const seconds = timer.remaining % 60;
    $("#timer-display").textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    const duration = timer.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;
    const circumference = 2 * Math.PI * 96;
    $("#timer-progress").style.strokeDashoffset = String(circumference * (1 - timer.remaining / duration));
    $("#timer-mode").textContent = timer.mode === "focus" ? "FOCUS SESSION" : "SHORT BREAK";
    $("#timer-caption").textContent = timer.mode === "focus" ? "One thing at a time" : "You've earned a breather";
    $("#timer-start").innerHTML = timer.running
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14m8-14v14"/></svg> Pause'
      : timer.remaining < (timer.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS)
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5Z"/></svg> Resume'
        : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5-10-6.5Z"/></svg> ${timer.mode === "focus" ? "Start focus" : "Start break"}`;
  }

  function stopTimer() {
    timer.running = false;
    if (timer.interval) window.clearInterval(timer.interval);
    timer.interval = null;
  }

  function tickTimer() {
    timer.remaining = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
    updateTimerDisplay();
    if (timer.remaining > 0) return;
    stopTimer();
    if (timer.mode === "focus") {
      addLearningSession(25);
      timer.mode = "break";
      timer.remaining = BREAK_SECONDS;
      showToast("Focus session complete! Take a well-earned break.");
    } else {
      timer.mode = "focus";
      timer.remaining = FOCUS_SECONDS;
      showToast("Break's over. Ready for another focus session?");
    }
    updateTimerDisplay();
  }

  function toggleTimer() {
    if (timer.running) {
      timer.remaining = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
      stopTimer();
      updateTimerDisplay();
      return;
    }
    timer.running = true;
    timer.deadline = Date.now() + timer.remaining * 1000;
    timer.interval = window.setInterval(tickTimer, 250);
    updateTimerDisplay();
  }

  function resetTimer() {
    stopTimer();
    timer.mode = "focus";
    timer.remaining = FOCUS_SECONDS;
    updateTimerDisplay();
  }

  function bindEvents() {
    $("#login-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("#login-name").value.trim();
      if (!name) {
        $("#login-message").textContent = "Enter your name to continue.";
        return;
      }
      state.userName = name;
      saveState();
      try {
        sessionStorage.setItem(SESSION_KEY, "active");
      } catch (error) {
        console.error("Could not save the local sign-in session.", error);
      }
      showDashboard(true);
    });
    $("#sign-out").addEventListener("click", () => {
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch (error) {
        console.error("Could not clear the local sign-in session.", error);
      }
      showDashboard(false);
    });
    $("#theme-toggle").addEventListener("click", () => {
      state.theme = state.theme === "light" ? "dark" : "light";
      updateTheme();
      saveState();
      renderCalendar();
    });
    $("#add-skill-open").addEventListener("click", () => openSkillModal());
    $("#skill-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      const name = String(formData.get("name") || "").trim();
      if (!name) return;
      const duplicate = state.skills.some((skill) => skill.name.toLowerCase() === name.toLowerCase() && skill.id !== editingSkillId);
      if (duplicate) {
        showToast("That skill is already on your list.", true);
        $("#skill-name").focus();
        return;
      }
      const progress = Math.max(0, Math.min(100, Number(formData.get("progress")) || 0));
      const wasEditing = Boolean(editingSkillId);
      if (wasEditing) {
        const skill = state.skills.find((entry) => entry.id === editingSkillId);
        if (skill) {
          skill.name = name;
          skill.category = String(formData.get("category") || "Other");
          skill.progress = progress;
        }
      } else {
        state.skills.push({
          id: makeId(),
          name,
          category: String(formData.get("category") || "Other"),
          progress,
          color: state.skills.length % SKILL_COLORS.length
        });
      }
      saveState();
      renderAll();
      renderRoadmapSkillOptions();
      closeModals();
      showToast(wasEditing ? "Progress updated. Keep it up!" : `${name} added to your skills.`);
    });
    $("#skill-progress").addEventListener("input", (event) => {
      $("#skill-progress-value").textContent = `${event.currentTarget.value}%`;
    });
    $("#add-roadmap-open").addEventListener("click", () => {
      renderRoadmapSkillOptions();
      openModal("roadmap-modal");
    });
    $("#roadmap-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      const title = String(formData.get("title") || "").trim();
      if (!title) return;
      state.roadmap.push({
        id: makeId(),
        title,
        skillId: String(formData.get("skill") || ""),
        done: false
      });
      saveState();
      renderAll();
      closeModals();
      showToast("Milestone added to your roadmap.");
    });
    $$("[data-close-modal]").forEach((button) => button.addEventListener("click", closeModals));
    $$(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) closeModals();
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeModals();
    });
    $("#analytics-period").addEventListener("change", renderAnalytics);
    $("#activity-year").addEventListener("change", renderCalendar);
    $("#timer-start").addEventListener("click", toggleTimer);
    $("#timer-reset").addEventListener("click", resetTimer);
    $("#start-session").addEventListener("click", () => {
      $("#focus").scrollIntoView({ behavior: "smooth", block: "center" });
      if (!timer.running) toggleTimer();
      $("#focus").classList.remove("focus-highlight");
      window.requestAnimationFrame(() => $("#focus").classList.add("focus-highlight"));
    });
    $("#sidebar-timer").addEventListener("click", () => $("#focus").scrollIntoView({ behavior: "smooth", block: "center" }));
    $("#mobile-menu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
    $$(".main-nav .nav-link").forEach((link) => {
      link.addEventListener("click", () => {
        $$(".main-nav .nav-link").forEach((navLink) => navLink.classList.remove("active"));
        link.classList.add("active");
        $("#sidebar").classList.remove("open");
      });
    });
    document.addEventListener("click", (event) => {
      if (window.innerWidth <= 820 && $("#sidebar").classList.contains("open") &&
          !$("#sidebar").contains(event.target) && !$("#mobile-menu").contains(event.target)) {
        $("#sidebar").classList.remove("open");
      }
    });
  }

  updateTheme();
  renderDate();
  renderAll();
  renderRoadmapSkillOptions();
  updateTimerDisplay();
  bindEvents();
  let hasSession = false;
  try {
    hasSession = sessionStorage.getItem(SESSION_KEY) === "active";
  } catch (error) {
    console.error("Could not restore the local sign-in session.", error);
  }
  showDashboard(hasSession);
})();