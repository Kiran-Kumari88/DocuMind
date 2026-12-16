from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from backend.rag import process_pdf, ask_question, clear_session
from backend import database as db  # NEW
from fastapi.staticfiles import StaticFiles


app = FastAPI(
    title="DocuMind API",
    description="AI-powered PDF Question Answering System",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
db.init_db()  # NEW


@app.get("/")
def home():
    return {
        "message": "DocuMind Backend is running!",
        "status": "success"
    }


# Upload PDF
@app.post("/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    session_id: str = Form(...)
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    original_filename = Path(file.filename).name
    unique_filename = f"{uuid4().hex}_{original_filename}"
    file_path = UPLOAD_DIR / unique_filename

    try:
        file_content = await file.read()

        if not file_content:
            raise HTTPException(
                status_code=400,
                detail="Uploaded PDF is empty."
            )

        file_path.write_bytes(file_content)

        chunks_count = process_pdf(
            file_path,
            session_id=session_id,
            original_filename=original_filename
        )

        db.add_document(session_id, original_filename)  # NEW

        return {
            "message": "PDF uploaded and processed successfully!",
            "filename": original_filename,
            "chunks_created": chunks_count,
            "status": "success"
        }

    except HTTPException:
        raise

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"PDF processing failed: {str(e)}"
        )

    finally:
        await file.close()


# Open PDF at the requested page
@app.get("/pdf/{stored_filename}")
def open_pdf(stored_filename: str):

    if Path(stored_filename).name != stored_filename:
        raise HTTPException(
            status_code=400,
            detail="Invalid filename."
        )

    file_path = (UPLOAD_DIR / stored_filename).resolve()

    if file_path.parent != UPLOAD_DIR.resolve():
        raise HTTPException(
            status_code=400,
            detail="Invalid file path."
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="PDF file not found."
        )

    return FileResponse(
        path=file_path,
        media_type="application/pdf"
    )


# Ask Question
class QuestionRequest(BaseModel):
    question: str
    session_id: str


@app.post("/ask")
def ask(request: QuestionRequest):
    try:
        result = ask_question(
            request.question,
            request.session_id
        )

        # NEW
        db.add_exchange(
            request.session_id,
            request.question,
            result["answer"],
            result["sources"]
        )

        return {
            "question": request.question,
            "answer": result["answer"],
            "sources": result["sources"],
            "status": "success"
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Question answering failed: {str(e)}"
        )


# New Chat / Clear Session
@app.delete("/session/{session_id}")
def delete_session(session_id: str):
    try:
        clear_session(session_id)
        db.delete_chat(session_id)  # NEW

        return {
            "message": "Session cleared successfully.",
            "status": "success"
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Session reset failed: {str(e)}"
        )


# NEW: chat history
@app.get("/chats")
def chats():
    return db.list_chats()


@app.get("/chats/{chat_id}")
def get_chat(chat_id: str):
    result = db.get_chat(chat_id)

    if result is None:
        raise HTTPException(status_code=404, detail="Chat not found.")

    return result
app.mount("/app", StaticFiles(directory=BASE_DIR / "frontend", html=True), name="frontend")