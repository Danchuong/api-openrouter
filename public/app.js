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
  const requestMessages = conversation.map((message) => ({
    role: message.role,
    content: message.content,
  }));
  promptInput.value = "";
  resizeTextarea();
  setBusyState(true, "Streaming...");
  const assistantMessage = addMessage("assistant", "");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: requestMessages,
      }),
    });

    if (!response.ok) {
      const payload = await response.json();
      throw new Error(payload.error || "Request failed.");
    }

    await readChatStream(response, assistantMessage);

    if (!assistantMessage.content.trim()) {
      assistantMessage.content = "Error: Empty response from model.";
      renderConversation();
    }

    setBusyState(false, "Ready");
  } catch (error) {
    assistantMessage.content = `Error: ${error.message}`;
    renderConversation();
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
  const message = { role, content };
  conversation.push(message);
  renderConversation();
  return message;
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

async function readChatStream(response, assistantMessage) {
  if (!response.body) {
    throw new Error("Streaming is not supported in this browser.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let doneReceived = false;

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const event = parseSseEvent(part);

      if (!event) {
        continue;
      }

      if (event.type === "delta") {
        assistantMessage.content += event.payload.content || "";
        renderConversation();
        statusText.textContent = "Streaming...";
      }

      if (event.type === "error") {
        throw new Error(event.payload.error || "Streaming request failed.");
      }

      if (event.type === "done") {
        doneReceived = true;
      }
    }
  }

  if (!doneReceived && !assistantMessage.content.trim()) {
    throw new Error("Stream ended before any content was received.");
  }
}

function parseSseEvent(chunk) {
  const lines = chunk.split("\n");
  let type = "message";
  const data = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      type = line.slice(6).trim();
      continue;
    }

    if (line.startsWith("data:")) {
      data.push(line.slice(5).trim());
    }
  }

  if (data.length === 0) {
    return null;
  }

  try {
    return {
      type,
      payload: JSON.parse(data.join("\n")),
    };
  } catch {
    return null;
  }
}
