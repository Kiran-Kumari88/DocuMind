
const API_URL = "https://documind-n7h7.onrender.com";

// DOM Elements
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const uploadCard = document.getElementById("uploadCard");
const documentList = document.getElementById("documentList");
const welcomeScreen = document.getElementById("welcomeScreen");
const messages = document.getElementById("messages");
const questionInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");
const uploadedStatusText = document.getElementById("uploadedStatusText");
const newChatBtn = document.getElementById("newChatBtn");
const chatArea = document.getElementById("chatArea");

// Session Management (NEW: remembered across refresh)
let sessionId = localStorage.getItem("chatId") || crypto.randomUUID();
localStorage.setItem("chatId", sessionId);

let uploadedDocuments = [];
let isUploading = false;
let isAsking = false;

console.log("DocuMind JS Loaded. Session:", sessionId);


// Check PDF
function isPdfFile(file) {
    return Boolean(
        file &&
        (
            file.name.toLowerCase().endsWith(".pdf") ||
            file.type === "application/pdf"
        )
    );
}


// Browse Button
if (browseBtn && fileInput) {
    browseBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();

        if (!isUploading) {
            fileInput.click();
        }
    });
}


// File Selection
if (fileInput) {
    fileInput.addEventListener("change", async () => {
        const files = Array.from(fileInput.files || []);

        fileInput.value = "";

        if (files.length > 0) {
            await uploadFiles(files);
        }
    });
}


// Drag and Drop
if (uploadCard) {
    uploadCard.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.stopPropagation();
        uploadCard.classList.add("dragover");
    });

    uploadCard.addEventListener("dragleave", (event) => {
        event.preventDefault();
        event.stopPropagation();
        uploadCard.classList.remove("dragover");
    });

    uploadCard.addEventListener("drop", async (event) => {
        event.preventDefault();
        event.stopPropagation();

        uploadCard.classList.remove("dragover");

        const files = Array.from(
            event.dataTransfer?.files || []
        );

        if (files.length > 0) {
            await uploadFiles(files);
        }
    });
}


// Upload PDFs
async function uploadFiles(files) {

    if (isUploading) return;

    const pdfFiles = files.filter(isPdfFile);

    if (pdfFiles.length === 0) {
        alert("Please select valid PDF files.");
        return;
    }

    if (pdfFiles.length !== files.length) {
        alert("Only PDF files are supported. Non-PDF files were skipped.");
    }

    isUploading = true;

    if (browseBtn) browseBtn.disabled = true;

    if (uploadedStatusText) {
        uploadedStatusText.textContent =
            "Uploading and processing documents...";
    }

    let successfulUploads = 0;

    try {

        for (const file of pdfFiles) {

            const formData = new FormData();

            formData.append("file", file);
            formData.append("session_id", sessionId);

            try {

                const response = await fetch(`${API_URL}/upload`, {
                    method: "POST",
                    body: formData
                });

                const rawText = await response.text();

                let result = {};

                try {
                    result = rawText ? JSON.parse(rawText) : {};
                } catch {
                    result = { detail: rawText };
                }

                if (!response.ok) {
                    throw new Error(
                        result.detail ||
                        result.error ||
                        `Upload failed (HTTP ${response.status})`
                    );
                }

                const savedName = result.filename || file.name;

                if (!uploadedDocuments.includes(savedName)) {
                    uploadedDocuments.push(savedName);
                    addDocumentToSidebar(savedName);
                }

                successfulUploads++;

                console.log("Uploaded:", savedName);

            } catch (error) {

                console.error("Upload error:", error);

                alert(
                    `Failed to upload ${file.name}: ${error.message}`
                );
            }
        }

    } finally {

        isUploading = false;

        if (browseBtn) browseBtn.disabled = false;
    }


    // Update UI after uploads
    if (successfulUploads > 0) {

        if (welcomeScreen) {
            welcomeScreen.style.display = "none";
        }

        if (questionInput) {
            questionInput.disabled = false;
            questionInput.placeholder =
                "Ask anything about your documents...";
        }

        if (sendBtn) {
            sendBtn.disabled = false;
        }

        if (uploadedStatusText) {
            uploadedStatusText.textContent =
                `${uploadedDocuments.length} document(s) ready for questions`;
        }

    } else {

        if (uploadedStatusText) {
            uploadedStatusText.textContent =
                "No documents uploaded successfully.";
        }
    }

    loadHistory(); // NEW
}


// Add Document to Sidebar
function addDocumentToSidebar(filename) {

    if (!documentList) return;

    const emptyText = documentList.querySelector(".empty-docs");

    if (emptyText) {
        emptyText.remove();
    }

    const item = document.createElement("div");
    item.className = "document-item";

    const icon = document.createElement("span");
    icon.className = "document-icon";
    icon.textContent = "▤";

    const name = document.createElement("span");
    name.className = "document-name";
    name.textContent = filename;
    name.title = filename;

    item.append(icon, name);

    documentList.appendChild(item);
}


// Add Message to Chat
function addMessage(text, type, sources = []) {

    if (!messages) return;

    const message = document.createElement("div");
    message.className = `message ${type}`;

    const avatar = document.createElement("div");

    avatar.className =
        `avatar ${type === "ai" ? "ai-avatar" : "user-avatar"}`;

    avatar.textContent = type === "ai" ? "✦" : "Y";

    const content = document.createElement("div");
    content.className = "message-content";

    content.textContent = text;

    // Display clickable source references
    if (
        type === "ai" &&
        Array.isArray(sources) &&
        sources.length > 0
    ) {

        const sourceBox = document.createElement("div");
        sourceBox.className = "sources";

        const heading = document.createElement("strong");
        heading.textContent = "Sources";

        sourceBox.appendChild(heading);

        sources.forEach((source) => {

            const sourceItem = document.createElement("a");

            sourceItem.className = "source-item";

            const pageText =
                source.page !== undefined
                    ? ` · Page ${source.page}`
                    : "";

            sourceItem.textContent =
                `${source.filename || "Document"}${pageText}`;

            if (source.stored_filename) {

                sourceItem.href =
                    `${API_URL}/pdf/${encodeURIComponent(source.stored_filename)}#page=${source.page}`;

                sourceItem.target = "_blank";
                sourceItem.rel = "noopener noreferrer";

            } else {

                sourceItem.href = "#";
                sourceItem.title = "PDF link is not available";
            }

            sourceBox.appendChild(sourceItem);
        });

        content.appendChild(sourceBox);
    }

    message.append(avatar, content);

    messages.appendChild(message);

    if (chatArea) {
        chatArea.scrollTop = chatArea.scrollHeight;
    }
}


// Ask Question
async function askQuestion() {

    if (!questionInput) return;

    const question = questionInput.value.trim();

    if (
        !question ||
        isAsking ||
        uploadedDocuments.length === 0
    ) {
        return;
    }

    isAsking = true;

    if (sendBtn) {
        sendBtn.disabled = true;
    }

    addMessage(question, "user");

    questionInput.value = "";

    const loading = document.createElement("div");

    loading.className = "loading";
    loading.textContent = "✦ DocuMind is thinking...";

    if (messages) {
        messages.appendChild(loading);
    }

    try {

        const response = await fetch(`${API_URL}/ask`, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                question: question,
                session_id: sessionId
            })
        });

        const rawText = await response.text();

        let result = {};

        try {
            result = rawText ? JSON.parse(rawText) : {};
        } catch {
            result = { detail: rawText };
        }

        if (!response.ok) {
            throw new Error(
                result.detail || "Something went wrong."
            );
        }

        loading.remove();

        addMessage(
            result.answer || "",
            "ai",
            result.sources || []
        );

    } catch (error) {

        console.error("Question error:", error);

        loading.remove();

        addMessage(
            `Sorry, an error occurred: ${error.message}`,
            "ai"
        );

    } finally {

        isAsking = false;

        if (sendBtn) {
            sendBtn.disabled = false;
        }

        questionInput.focus();

        loadHistory(); // NEW
    }
}


// Send Button
if (sendBtn) {
    sendBtn.addEventListener("click", askQuestion);
}


// Enter to Send, Shift+Enter for New Line
if (questionInput) {

    questionInput.addEventListener("keydown", (event) => {

        if (
            event.key === "Enter" &&
            !event.shiftKey
        ) {
            event.preventDefault();
            askQuestion();
        }
    });
}


// Suggestion Buttons
document.querySelectorAll(".suggestion-btn").forEach((button) => {

    button.addEventListener("click", () => {

        if (uploadedDocuments.length === 0) {
            alert("Please upload a PDF first.");
            return;
        }

        if (questionInput) {
            questionInput.value = button.textContent.trim();
        }

        askQuestion();
    });
});


// New Chat (old chat stays saved)
if (newChatBtn) {

    newChatBtn.addEventListener("click", () => {

        if (isUploading || isAsking) {
            alert("Please wait until the current operation finishes.");
            return;
        }

        sessionId = crypto.randomUUID();
        localStorage.setItem("chatId", sessionId); // NEW

        uploadedDocuments = [];

        if (messages) {
            messages.innerHTML = "";
        }

        if (documentList) {
            documentList.innerHTML =
                '<p class="empty-docs">No documents uploaded yet</p>';
        }

        if (welcomeScreen) {
            welcomeScreen.style.display = "block";
        }

        if (questionInput) {
            questionInput.value = "";
            questionInput.disabled = true;
            questionInput.placeholder =
                "Upload a document first, then ask anything...";
        }

        if (sendBtn) {
            sendBtn.disabled = true;
        }

        if (uploadedStatusText) {
            uploadedStatusText.textContent =
                "Upload a PDF to get started";
        }

        loadHistory(); // NEW

        console.log("New Chat started. Session:", sessionId);
    });
}


// NEW: Chat history
async function loadHistory() {
    const chats = await (await fetch(`${API_URL}/chats`)).json();
    const list = document.getElementById("historyList");
    list.innerHTML = "";

    chats.forEach((chat) => {
        const row = document.createElement("div");
        row.className = `history-item ${chat.id === sessionId ? "active" : ""}`;

        const open = document.createElement("button");
        open.className = "history-title";
        open.textContent = chat.title;
        open.onclick = () => openChat(chat.id);

        const remove = document.createElement("button");
        remove.className = "history-delete";
        remove.textContent = "✕";
        remove.onclick = () => deleteChat(chat.id);

        row.append(open, remove);
        list.appendChild(row);
    });
}

async function openChat(id) {
    if (isUploading || isAsking) return;

    const response = await fetch(`${API_URL}/chats/${id}`);
    if (!response.ok) return loadHistory();
    const chat = await response.json();

    newChatBtn.click(); // reset the screen
    sessionId = id;
    localStorage.setItem("chatId", id);

    uploadedDocuments = chat.documents;
    uploadedDocuments.forEach(addDocumentToSidebar);
    welcomeScreen.style.display = "none";
    questionInput.disabled = false;
    questionInput.placeholder = "Ask anything about your documents...";
    sendBtn.disabled = false;
    uploadedStatusText.textContent =
        `${uploadedDocuments.length} document(s) ready for questions`;
    chat.messages.forEach((m) => addMessage(m.text, m.type, m.sources));
    loadHistory();
}

function deleteChat(id) {
    if (isUploading || isAsking) return;

    const box = document.createElement("dialog");
    box.className = "confirm-box";
    box.innerHTML = `
        <form method="dialog">
            <h3>Delete chat?</h3>
            <p>This chat will be removed from your history.</p>
            <button value="cancel">Cancel</button>
            <button value="delete" class="danger">Delete</button>
        </form>`;

    box.addEventListener("close", async () => {
        const choice = box.returnValue;
        box.remove();
        if (choice !== "delete") return;

        await fetch(`${API_URL}/session/${id}`, { method: "DELETE" });
        if (id === sessionId) newChatBtn.click();
        loadHistory();
    });

    document.body.appendChild(box);
    box.showModal();
}

openChat(sessionId);

console.log("DocuMind frontend ready.");