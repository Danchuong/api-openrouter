const form = document.getElementById("chatForm");
const messagesContainer = document.getElementById("messages");
const promptInput = document.getElementById("promptInput");
const sendButton = document.getElementById("sendButton");
const resetButton = document.getElementById("resetButton");
const statusText = document.getElementById("statusText");
const modelName = document.getElementById("modelName");
const messageTemplate = document.getElementById("messageTemplate");

const conversation = [];

renderEmptyState();
loadConfig();

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const prompt = promptInput.value.trim();

  if (!prompt) {
    return;
  }

  addMessage("user", prompt);
  promptInput.value = "";
  resizeTextarea();
  setBusyState(true, "Thinking...");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: conversation,
      }),
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error || "Request failed.");
    }

    addMessage("assistant", payload.reply);
    setBusyState(false, "Ready");
  } catch (error) {
    addMessage("assistant", `Error: ${error.message}`);
    setBusyState(false, "Request failed");
  }
});

resetButton.addEventListener("click", () => {
  conversation.length = 0;
  renderConversation();
  setBusyState(false, "Ready");
  promptInput.focus();
});

promptInput.addEventListener("input", resizeTextarea);

promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    const payload = await response.json();
    modelName.textContent = payload.model || "Not configured";
  } catch {
    modelName.textContent = "Unavailable";
  }
}

function addMessage(role, content) {
  conversation.push({ role, content });
  renderConversation();
}

function renderConversation() {
  messagesContainer.innerHTML = "";

  if (conversation.length === 0) {
    renderEmptyState();
    return;
  }

  for (const message of conversation) {
    const node = messageTemplate.content.firstElementChild.cloneNode(true);
    node.classList.add(message.role);
    node.querySelector(".message-role").textContent = message.role;
    node.querySelector(".message-bubble").textContent = message.content;
    messagesContainer.appendChild(node);
  }

  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function renderEmptyState() {
  messagesContainer.innerHTML = `
    <div class="empty-state">
      <p>Cuộc hội thoại hiện trống.</p>
      <p>Điền <code>OPENROUTER_API_KEY</code> và <code>OPENROUTER_MODEL</code> vào <code>.env</code>, rồi bắt đầu chat.</p>
    </div>
  `;
}

function setBusyState(isBusy, text) {
  sendButton.disabled = isBusy;
  resetButton.disabled = isBusy;
  promptInput.disabled = isBusy;
  statusText.textContent = text;

  if (!isBusy) {
    promptInput.focus();
  }
}

function resizeTextarea() {
  promptInput.style.height = "auto";
  promptInput.style.height = `${Math.min(promptInput.scrollHeight, 240)}px`;
}
