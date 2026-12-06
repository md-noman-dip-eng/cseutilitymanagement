
"use strict";

// OUMS - Office Utility Management System

document.addEventListener("DOMContentLoaded", function () {

  const sidebar = document.getElementById("sidebar");
  const menuBtn = document.getElementById("menuBtn");
  const themeBtn = document.getElementById("themeBtn");

  const dashboardPage = document.getElementById("dashboardPage");
  const modulePage = document.getElementById("modulePage");

  const pageTitle = document.getElementById("pageTitle");
  const moduleTitle = document.getElementById("moduleTitle");
  const placeholderTitle = document.getElementById("placeholderTitle");

  const modal = document.getElementById("entryModal");
  const entryForm = document.getElementById("entryForm");

  const activityTable = document.getElementById("activityTable");

  let currentPage = "Dashboard";

  // Display Current Date

  function updateDate() {
    const dateElement = document.getElementById("currentDate");

    dateElement.textContent = new Date().toLocaleDateString("en-GB", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  updateDate();

  // Sidebar Navigation

  function openPage(page) {

    currentPage = page;

    pageTitle.textContent =
      page === "Dashboard" ? "Dashboard Overview" : page;

    if (page === "Dashboard") {
      dashboardPage.classList.remove("hidden");
      modulePage.classList.add("hidden");
    } else {
      dashboardPage.classList.add("hidden");
      modulePage.classList.remove("hidden");

      moduleTitle.textContent = page;
      placeholderTitle.textContent = page + " Configuration";
    }

    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === page
      );
    });

    sidebar.classList.remove("open");
  }

  document.querySelectorAll("[data-page]").forEach(button => {

    button.addEventListener("click", function () {
      openPage(this.dataset.page);
    });

  });

  // Mobile Menu

  menuBtn.addEventListener("click", function () {
    sidebar.classList.toggle("open");
  });

  // Dark and Light Theme

  themeBtn.addEventListener("click", function () {
    document.body.classList.toggle("dark");

    themeBtn.textContent =
      document.body.classList.contains("dark")
        ? "☀ Light"
        : "◐ Theme";
  });

  // Open New Entry Modal

  function openModal() {

    modal.classList.remove("hidden");

    document.getElementById("entryDate").value =
      new Date().toLocaleDateString("en-CA");

    const moduleSelect = document.getElementById("entryModule");

    if (currentPage !== "Dashboard") {
      const options = Array.from(moduleSelect.options);

      const matchingOption = options.find(
        option => option.value === currentPage
      );

      if (matchingOption) {
        moduleSelect.value = currentPage;
      }
    }
  }

  function closeModal() {
    modal.classList.add("hidden");
  }

  document.getElementById("newEntryBtn")
    .addEventListener("click", openModal);

  document.getElementById("moduleEntryBtn")
    .addEventListener("click", openModal);

  document.getElementById("closeModal")
    .addEventListener("click", closeModal);

  document.getElementById("cancelEntry")
    .addEventListener("click", closeModal);

  modal.addEventListener("click", function (event) {
    if (event.target === modal) {
      closeModal();
    }
  });

  // Recent Activity

  let activities = [];

  function renderActivities() {

    if (activities.length === 0) {

      activityTable.innerHTML = `
        <tr>
          <td colspan="4" class="empty-state">
            No entries yet. Click New Entry to add a record.
          </td>
        </tr>
      `;

      return;
    }

    activityTable.innerHTML = activities.map(item => {

      const safeModule = escapeHTML(item.module);
      const safeDescription = escapeHTML(item.description);
      const safeStatus = escapeHTML(item.status);

      return `
        <tr>
          <td>${safeModule}</td>
          <td>${item.date}</td>
          <td>${safeDescription}</td>
          <td>${safeStatus}</td>
        </tr>
      `;

    }).join("");

  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      }[char];
    });
  }

  // Save New Entry

  entryForm.addEventListener("submit", function (event) {

    event.preventDefault();

    const module = document.getElementById("entryModule").value;
    const date = document.getElementById("entryDate").value;
    const description =
      document.getElementById("entryDescription").value.trim();

    const status = document.getElementById("entryStatus").value;

    if (!module || !date || !description) {
      alert("Please complete all required fields.");
      return;
    }

    activities.unshift({
      module,
      date,
      description,
      status
    });

    renderActivities();

    entryForm.reset();
    closeModal();

    alert("Entry added to the current session.");

    openPage("Dashboard");

  });

  // Initial Setup

  renderActivities();
  openPage("Dashboard");

});
