import { createIcons, GraduationCap, Settings, Search, ArrowLeft, Download, Plus, UploadCloud, ChevronRight, List, CheckCircle2, Clock, Check, X, PartyPopper, BarChart3, ListChecks, FileSpreadsheet, Minus } from 'lucide';
import { auth, db, loginWithGoogle, logout, collection, doc, setDoc, getDoc, getDocs, query, where, onSnapshot, serverTimestamp, orderBy, increment, updateDoc, writeBatch, handleFirestoreError } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import * as XLSX from 'xlsx';
import confetti from 'canvas-confetti';
import Toastify from 'toastify-js';
import { Exam, Question, Attempt, Result } from './types';

// State
let currentUser: User | null = null;
let currentExam: Exam | null = null;
let currentQuestions: Question[] = [];
let currentAttempt: Attempt | null = null;
let currentQuestionIndex = 0;
let countdownInterval: any = null;

const ADMIN_EMAIL = 'sahilbusiness4@gmail.com';

// DOM Elements
const authOverlay = document.getElementById('auth-overlay')!;
const loginBtn = document.getElementById('login-btn') as HTMLButtonElement;
const loginBtnOverlay = document.getElementById('login-btn-overlay') as HTMLButtonElement;
const logoutBtn = document.getElementById('logout-btn') as HTMLButtonElement;
const userDisplayName = document.getElementById('user-display-name')!;
const userInfo = document.getElementById('user-info')!;
const activeCount = document.getElementById('active-count')!;
const studentCount = document.getElementById('student-count')!;

const viewDashboard = document.getElementById('view-dashboard')!;
const viewAdmin = document.getElementById('view-admin')!;
const viewExam = document.getElementById('view-exam')!;
const viewResults = document.getElementById('view-results')!;

const adminToggleContainer = document.getElementById('admin-toggle-container')!;
const goAdminBtn = document.getElementById('go-admin') as HTMLButtonElement;
const goBackDashboardBtn = document.getElementById('go-back-dashboard') as HTMLButtonElement;

const examList = document.getElementById('exam-list')!;
const adminExamList = document.getElementById('admin-exam-list')!;

const excelInput = document.getElementById('excel-input') as HTMLInputElement;
const processUploadBtn = document.getElementById('process-upload-btn')!;
const dropZone = document.getElementById('drop-zone')!;
const downloadSampleBtn = document.getElementById('download-sample') as HTMLButtonElement;

const loader = document.getElementById('loader')!;
const loaderText = document.getElementById('loader-text')!;

// Exam Views
const examTitle = document.getElementById('exam-title')!;
const countdownDisplay = document.getElementById('timer-display')!;
const subjectTabs = document.getElementById('subject-tabs')!;
const paletteGrid = document.getElementById('palette-grid')!;
const questionLabel = document.getElementById('question-label')!;
const qNumDisplay = document.getElementById('q-num-display') || { textContent: '' }; // Found in HTML as p tag span
const qSubjectDisplay = document.getElementById('question-subject');
const optionsGrid = document.getElementById('options-grid')!;
const nextQBtn = document.getElementById('next-q-btn') as HTMLButtonElement;
const prevQBtn = document.getElementById('prev-q-btn') as HTMLButtonElement;
const clearQBtn = document.getElementById('clear-q-btn') as HTMLButtonElement;
const submitExamBtn = document.getElementById('submit-exam-btn') as HTMLButtonElement;

// Results View
const resultsOverall = document.getElementById('results-overall')!;
const resultsSubjects = document.getElementById('results-subjects')!;
const resultsReviewList = document.getElementById('results-review-list')!;
const resultsToHomeBtn = document.getElementById('results-to-home') as HTMLButtonElement;
const exportCsvBtn = document.getElementById('export-csv-btn') as HTMLButtonElement;

// --- HELPERS ---

const debounce = (fn: Function, ms = 300) => {
    let timeoutId: ReturnType<typeof setTimeout>;
    return function (this: any, ...args: any[]) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => fn.apply(this, args), ms);
    };
};

const showLoader = (text = 'Processing...') => {
    loaderText.textContent = text;
    loader.classList.remove('hidden');
};

const hideLoader = () => loader.classList.add('hidden');

const toast = (text: string, type: 'success' | 'error' = 'success') => {
    Toastify({
        text,
        duration: 3000,
        gravity: "top",
        position: "right",
        style: {
            background: type === 'success' ? "#10b981" : "#ef4444",
            borderRadius: "12px",
            boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)"
        }
    }).showToast();
};

const switchView = (viewId: 'dashboard' | 'admin' | 'exam' | 'results') => {
    [viewDashboard, viewAdmin, viewExam, viewResults].forEach(v => v.classList.add('hidden'));
    document.getElementById(`view-${viewId}`)?.classList.remove('hidden');
    
    // Hide nav strictly in exam mode for focus
    if (viewId === 'exam') {
        document.querySelector('nav')?.classList.add('hidden');
    } else {
        document.querySelector('nav')?.classList.remove('hidden');
    }

    if (viewId === 'dashboard') loadExams();
};

// --- AUTH ---

onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
        authOverlay.classList.add('hidden');
        userInfo.classList.remove('hidden', 'flex');
        userInfo.classList.add('flex');
        loginBtn.classList.add('hidden');
        userDisplayName.textContent = user.displayName || user.email;
        
        if (user.email === ADMIN_EMAIL) {
            adminToggleContainer.classList.remove('hidden');
        }

        switchView('dashboard');
        listenToActiveStudents();
    } else {
        authOverlay.classList.remove('hidden');
        userInfo.classList.add('hidden');
        loginBtn.classList.remove('hidden');
        adminToggleContainer.classList.add('hidden');
    }
    createIcons({ icons: { GraduationCap, Settings, Search, ArrowLeft, Download, Plus, UploadCloud, ChevronRight, List, CheckCircle2, Clock, Check, X, PartyPopper, BarChart3, ListChecks, FileSpreadsheet } });
});

loginBtn.onclick = loginBtnOverlay.onclick = async () => {
    try {
        await loginWithGoogle();
    } catch (e) {
        toast("Login failed", "error");
    }
};

logoutBtn.onclick = () => logout();

// --- DASHBOARD ---

async function loadExams() {
    examList.innerHTML = '<div class="col-span-full py-20 text-center"><div class="animate-spin w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full mx-auto"></div></div>';
    try {
        const q = query(collection(db, 'exams'), where('active', '==', true), orderBy('createdAt', 'desc'));
        const snap = await getDocs(q);
        
        if (snap.empty) {
            examList.innerHTML = `
                <div class="col-span-full py-20 text-center bg-slate-900/50 rounded-3xl border border-dashed border-slate-800">
                    <i data-lucide="search" class="w-12 h-12 text-slate-700 mx-auto mb-4"></i>
                    <p class="text-slate-500">No active exams at the moment.</p>
                </div>
            `;
            createIcons({ icons: { Search } });
            return;
        }

        examList.innerHTML = '';
        snap.forEach(docSnap => {
            const exam = { id: docSnap.id, ...docSnap.data() } as Exam;
            const card = document.createElement('div');
            card.className = "group bg-slate-900 p-6 rounded-2xl border border-slate-800 hover:border-indigo-500/50 transition-all cursor-pointer shadow-lg";
            card.innerHTML = `
                <div class="space-y-4">
                    <div class="flex justify-between items-start">
                        <div class="p-3 bg-indigo-500/10 rounded-xl text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                            <i data-lucide="list" class="w-6 h-6"></i>
                        </div>
                        <span class="text-xs font-bold text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded">ACTIVE</span>
                    </div>
                    <div class="flex flex-col gap-1">
                        <h3 class="text-xl font-bold text-white group-hover:text-indigo-400 transition-colors">${exam.name}</h3>
                        <div class="flex items-center gap-4 text-slate-500 text-xs">
                            <span class="flex items-center gap-1"><i data-lucide="clock" class="w-3 h-3"></i> ${exam.duration}m</span>
                            <span class="flex items-center gap-1"><i data-lucide="file-spreadsheet" class="w-3 h-3"></i> ${exam.questionCount || 0} Questions</span>
                        </div>
                    </div>
                    <button class="w-full bg-slate-800 group-hover:bg-indigo-600 text-white font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2">
                        Start Exam
                        <i data-lucide="chevron-right" class="w-4 h-4"></i>
                    </button>
                </div>
            `;
            card.onclick = () => startExam(exam);
            examList.appendChild(card);
        });
        createIcons({ 
            icons: { List, ChevronRight, Clock, FileSpreadsheet },
            nameAttr: 'data-lucide'
        });
    } catch (e) {
        toast("Failed to load exams", "error");
    }
}

// --- ADMIN ---

goAdminBtn.onclick = () => {
    switchView('admin');
    loadAdminExams();
};

goBackDashboardBtn.onclick = () => switchView('dashboard');

async function loadAdminExams() {
    adminExamList.innerHTML = '';
    const q = query(collection(db, 'exams'), where('createdBy', '==', currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);

    snap.forEach(docSnap => {
        const exam = { id: docSnap.id, ...docSnap.data() } as Exam;
        const row = document.createElement('div');
        row.className = "p-6 flex items-center justify-between group hover:bg-slate-800/30 transition-all";
        row.innerHTML = `
            <div>
                <h4 class="font-bold text-white">${exam.name}</h4>
                <p class="text-xs text-slate-500">${new Date(exam.createdAt.toDate()).toLocaleDateString()}</p>
            </div>
            <div class="flex items-center gap-4">
                <button class="toggle-active text-xs font-bold ${exam.active ? 'text-emerald-400' : 'text-slate-500'}">${exam.active ? 'ACTIVE' : 'INACTIVE'}</button>
                <button class="delete-exam text-slate-600 hover:text-red-400"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
        `;
        row.querySelector('.toggle-active')?.addEventListener('click', async () => {
            await updateDoc(doc(db, 'exams', exam.id), { active: !exam.active });
            loadAdminExams();
        });
        row.querySelector('.delete-exam')?.addEventListener('click', async () => {
            if(confirm('Are you absolutely sure? This will delete the exam and all associated questions permanently.')) {
                showLoader("Deleting exam and questions...");
                try {
                    const qSnap = await getDocs(query(collection(db, 'questions'), where('examId', '==', exam.id)));
                    const batch = writeBatch(db);
                    
                    qSnap.forEach(qDoc => batch.delete(qDoc.ref));
                    batch.delete(doc(db, 'exams', exam.id));
                    
                    await batch.commit();
                    toast("Exam deleted completely", "success");
                    loadAdminExams();
                } catch (e) {
                    toast("Failed to delete exam", "error");
                } finally {
                    hideLoader();
                }
            }
        });
        adminExamList.appendChild(row);
    });
    createIcons({ icons: { X } });
}

// Upload Handling
dropZone.onclick = () => excelInput.click();
excelInput.onchange = (e: any) => {
    const file = e.target.files[0];
    if (file) {
        dropZone.querySelector('p')!.textContent = `File Selected: ${file.name}`;
        dropZone.classList.add('border-indigo-500', 'bg-indigo-500/5');
    }
};

processUploadBtn.onclick = async () => {
    const name = (document.getElementById('new-exam-name') as HTMLInputElement).value;
    const duration = parseInt((document.getElementById('new-exam-duration') as HTMLInputElement).value);
    const marks = parseInt((document.getElementById('new-exam-marks') as HTMLInputElement).value);
    const negative = parseFloat((document.getElementById('new-exam-negative') as HTMLInputElement).value);
    const file = excelInput.files?.[0];

    if (!name || !duration || !file) {
        return toast("Please fill all fields and select a file", "error");
    }

    showLoader("Parsing Excel & Creating Exam...");
    
    try {
        const reader = new FileReader();
        reader.onload = async (e: any) => {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet);

            // Validate columns
            // Expected: Subject | Question No | Correct Answer
            const firstRow = jsonData[0];
            if (!firstRow || !firstRow['Subject'] || !firstRow['Question No'] || !firstRow['Correct Answer']) {
                hideLoader();
                return toast("Invalid Excel format. Need: Subject, Question No, Correct Answer", "error");
            }

            // Create Exam
            const examRef = doc(collection(db, 'exams'));
            const examId = examRef.id;
            
            const batch = writeBatch(db);
            
            batch.set(examRef, {
                name,
                duration,
                createdAt: serverTimestamp(),
                active: true,
                createdBy: currentUser?.uid,
                questionCount: jsonData.length
            });

            // Save Questions
            jsonData.forEach((row, index) => {
                const questionRef = doc(collection(db, 'questions'));
                batch.set(questionRef, {
                    examId,
                    subject: String(row['Subject']),
                    questionNo: parseInt(row['Question No']),
                    correctAnswer: String(row['Correct Answer']).toUpperCase().trim(),
                    marks,
                    negative
                });
            });

            await batch.commit();
            hideLoader();
            toast("Exam uploaded successfully!");
            (document.getElementById('new-exam-name') as HTMLInputElement).value = '';
            excelInput.value = '';
            dropZone.querySelector('p')!.textContent = 'Drag & drop Excel or browse';
            loadAdminExams();
        };
        reader.readAsArrayBuffer(file);
    } catch (e) {
        hideLoader();
        toast("Upload failed", "error");
    }
};

downloadSampleBtn.onclick = () => {
    const data = [
        ["Subject", "Question No", "Correct Answer"],
        ["Physics", 1, "A"],
        ["Physics", 2, "B"],
        ["Chemistry", 1, "C"],
        ["Maths", 1, "D"]
    ];
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Questions");
    XLSX.writeFile(wb, "exam_sample.xlsx");
};

// --- STUDENT FLOW: EXAM ---

async function startExam(exam: Exam) {
    if (!confirm(`Are you ready to start ${exam.name}? The timer will begin immediately.`)) return;
    
    currentExam = exam;
    showLoader("Loading Exam Structure...");
    
    try {
        const q = query(collection(db, 'questions'), where('examId', '==' , exam.id));
        const snap = await getDocs(q);
        currentQuestions = snap.docs.map(d => ({ id: d.id, ...d.data() } as Question))
            .sort((a, b) => {
                if (a.subject !== b.subject) return a.subject.localeCompare(b.subject);
                return a.questionNo - b.questionNo;
            });

        // Initialize Attempt
        const attemptRef = doc(db, 'attempts', `${currentUser?.uid}_${exam.id}`);
        const attemptSnap = await getDoc(attemptRef);
        
        if (attemptSnap.exists() && attemptSnap.data().submittedAt) {
            hideLoader();
            toast("You have already submitted this exam.", "error");
            loadResults(exam.id, currentUser!.uid);
            return;
        }

        if (!attemptSnap.exists()) {
            await setDoc(attemptRef, {
                examId: exam.id,
                studentId: currentUser?.uid,
                studentName: currentUser?.displayName || currentUser?.email,
                answers: {},
                startedAt: serverTimestamp(),
                submittedAt: null
            });
            currentAttempt = {
                id: attemptRef.id,
                examId: exam.id,
                studentId: currentUser!.uid,
                studentName: currentUser!.displayName || currentUser!.email,
                answers: {},
                startedAt: new Date(),
                submittedAt: null
            };
        } else {
            currentAttempt = { id: attemptSnap.id, ...attemptSnap.data() } as Attempt;
        }

        currentQuestionIndex = 0;
        setupUI();
        startTimer(exam.duration);
        hideLoader();
        switchView('exam');
        trackActiveStudent(1);
    } catch (e) {
        hideLoader();
        toast("Failed to initialize exam", "error");
    }
}

function setupUI() {
    examTitle.textContent = currentExam?.name || '';
    renderSubjectTabs();
    renderPalette();
    renderQuestion();
}

function renderSubjectTabs() {
    const subjects = [...new Set(currentQuestions.map(q => q.subject))];
    subjectTabs.innerHTML = '';
    subjects.forEach(sub => {
        const btn = document.createElement('button');
        const isActive = currentQuestions[currentQuestionIndex].subject === sub;
        btn.className = `px-6 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${isActive ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-500 hover:text-slate-300 border border-slate-800'}`;
        btn.textContent = sub;
        btn.onclick = () => {
            const firstIndex = currentQuestions.findIndex(q => q.subject === sub);
            currentQuestionIndex = firstIndex;
            renderUIUpdate();
        };
        subjectTabs.appendChild(btn);
    });
}

function renderPalette() {
    paletteGrid.innerHTML = '';
    currentQuestions.forEach((q, i) => {
        const btn = document.createElement('button');
        const isAttempted = !!currentAttempt?.answers[q.id];
        const isCurrent = currentQuestionIndex === i;
        btn.className = `palette-item flex items-center justify-center w-10 h-10 rounded-lg text-sm font-bold border transition-all ${isCurrent ? 'current' : isAttempted ? 'attempted' : 'bg-slate-800 border-slate-700 text-slate-500'}`;
        btn.textContent = String(q.questionNo);
        btn.onclick = () => {
            currentQuestionIndex = i;
            renderUIUpdate();
        };
        paletteGrid.appendChild(btn);
    });
}

function renderQuestion() {
    const q = currentQuestions[currentQuestionIndex];
    questionLabel.textContent = `Question ${q.questionNo}`;
    if(qNumDisplay) qNumDisplay.textContent = String(q.questionNo);
    if(qSubjectDisplay) qSubjectDisplay.textContent = q.subject;
    
    // Options
    const selected = currentAttempt?.answers[q.id];
    document.querySelectorAll('.option-btn').forEach(node => {
        const btn = node as HTMLButtonElement;
        btn.classList.remove('selected');
        const opt = btn.getAttribute('data-option');
        if (opt === selected) btn.classList.add('selected');
        
        btn.onclick = () => selectOption(q.id, opt!);
    });

    // Nav
    prevQBtn.disabled = currentQuestionIndex === 0;
    prevQBtn.style.opacity = currentQuestionIndex === 0 ? '0.5' : '1';
}

function renderUIUpdate() {
    renderSubjectTabs();
    renderPalette();
    renderQuestion();
}

const debouncedSave = debounce(async (attemptId: string, questionId: string, option: string | null) => {
    try {
        await updateDoc(doc(db, 'attempts', attemptId), {
            [`answers.${questionId}`]: option === null ? null : option
        });
    } catch (e) {
        console.error("Auto-save failed", e);
    }
}, 500);

async function selectOption(questionId: string, option: string) {
    if (!currentAttempt) return;
    
    // Toggle off if same clicked? Usually not in exams, just select.
    currentAttempt.answers[questionId] = option;
    renderUIUpdate();
    debouncedSave(currentAttempt.id, questionId, option);
}

clearQBtn.onclick = async () => {
    const q = currentQuestions[currentQuestionIndex];
    if (currentAttempt && currentAttempt.answers[q.id]) {
        if (!confirm("Clear this answer?")) return;
        
        delete currentAttempt.answers[q.id];
        renderUIUpdate();
        debouncedSave(currentAttempt.id, q.id, null);
    }
};

nextQBtn.onclick = () => {
    if (currentQuestionIndex < currentQuestions.length - 1) {
        currentQuestionIndex++;
        renderUIUpdate();
    }
};

prevQBtn.onclick = () => {
    if (currentQuestionIndex > 0) {
        currentQuestionIndex--;
        renderUIUpdate();
    }
};

submitExamBtn.onclick = () => submitExam();

async function submitExam() {
    if (!confirm("Are you sure you want to submit the exam?")) return;
    
    showLoader("Evaluating your responses...");
    clearInterval(countdownInterval);
    
    try {
        // Final save
        await updateDoc(doc(db, 'attempts', currentAttempt!.id), {
            submittedAt: serverTimestamp()
        });

        const result = calculateResult();
        await setDoc(doc(db, 'results', `${currentUser?.uid}_${currentExam?.id}`), result);

        hideLoader();
        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
        toast("Exam submitted successfully!");
        trackActiveStudent(-1);
        displayResults(result);
    } catch (e) {
        hideLoader();
        toast("Submission failed", "error");
    }
}

function calculateResult(): Result {
    const totals = {
        correct: 0,
        wrong: 0,
        skipped: 0,
        totalMarks: 0,
        accuracy: 0,
        totalQuestions: currentQuestions.length
    };

    const subjectSummary: Record<string, any> = {};
    const review: any[] = [];

    currentQuestions.forEach(q => {
        const marked = currentAttempt?.answers[q.id] || '';
        const isCorrect = marked === q.correctAnswer;
        const isSkipped = !marked;
        
        let marks = 0;
        let status: 'Correct' | 'Wrong' | 'Skipped' = 'Skipped';

        if (isSkipped) {
            totals.skipped++;
            status = 'Skipped';
        } else if (isCorrect) {
            totals.correct++;
            marks = q.marks;
            status = 'Correct';
        } else {
            totals.wrong++;
            marks = -q.negative;
            status = 'Wrong';
        }

        totals.totalMarks += marks;

        // Subject Breakdown
        if (!subjectSummary[q.subject]) {
            subjectSummary[q.subject] = { correct: 0, wrong: 0, skipped: 0, marks: 0, total: 0 };
        }
        subjectSummary[q.subject][status.toLowerCase()]++;
        subjectSummary[q.subject].marks += marks;
        subjectSummary[q.subject].total++;

        review.push({
            questionNo: q.questionNo,
            subject: q.subject,
            marked,
            correct: q.correctAnswer,
            status,
            marksAwarded: marks
        });
    });

    const attempted = totals.totalQuestions - totals.skipped;
    totals.accuracy = attempted > 0 ? (totals.correct / attempted) * 100 : 0;

    return {
        id: `${currentUser?.uid}_${currentExam?.id}`,
        examId: currentExam!.id,
        studentId: currentUser!.uid,
        totals,
        subjectSummary,
        review,
        submittedAt: new Date()
    };
}

function startTimer(minutes: number) {
    let seconds = minutes * 60;
    clearInterval(countdownInterval);
    
    countdownInterval = setInterval(() => {
        seconds--;
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        
        countdownDisplay.textContent = `${h > 0 ? String(h).padStart(2, '0') + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        
        if (seconds <= 300) { // Last 5 mins warning
            countdownDisplay.classList.remove('bg-red-500/10');
            countdownDisplay.classList.add('bg-red-600', 'text-white', 'scale-110');
        }

        if (seconds <= 0) {
            clearInterval(countdownInterval);
            submitExam();
        }
    }, 1000);
}

// --- RESULTS ---

async function loadResults(examId: string, studentId: string) {
    showLoader("Loading results...");
    try {
        const snap = await getDoc(doc(db, 'results', `${studentId}_${examId}`));
        if (snap.exists()) {
            displayResults(snap.data() as Result);
        } else {
            toast("Result not found", "error");
            switchView('dashboard');
        }
        hideLoader();
    } catch (e) {
        hideLoader();
        toast("Failed to load result", "error");
    }
}

function displayResults(result: Result) {
    switchView('results');
    
    // Overall Stats
    resultsOverall.innerHTML = `
        <div class="bg-slate-900/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-800 text-center hover:bg-slate-800/50 transition-all">
            <div class="w-10 h-10 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400 mx-auto mb-3">
                <i data-lucide="bar-chart-3" class="w-5 h-5"></i>
            </div>
            <p class="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Total Marks</p>
            <h4 class="text-3xl font-extrabold text-white">${result.totals.totalMarks}</h4>
        </div>
        <div class="bg-slate-900/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-800 text-center hover:bg-slate-800/50 transition-all">
            <div class="w-10 h-10 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-400 mx-auto mb-3">
                <i data-lucide="check-circle-2" class="w-5 h-5"></i>
            </div>
            <p class="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Accuracy</p>
            <h4 class="text-3xl font-extrabold text-emerald-400">${result.totals.accuracy.toFixed(1)}%</h4>
        </div>
        <div class="bg-slate-900/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-800 text-center hover:bg-slate-800/50 transition-all">
            <div class="w-10 h-10 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400 mx-auto mb-3">
                <i data-lucide="check" class="w-5 h-5"></i>
            </div>
            <p class="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Correct</p>
            <h4 class="text-3xl font-extrabold text-white">${result.totals.correct}</h4>
        </div>
        <div class="bg-slate-900/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-800 text-center hover:bg-slate-800/50 transition-all">
            <div class="w-10 h-10 bg-red-500/10 rounded-full flex items-center justify-center text-red-400 mx-auto mb-3">
                <i data-lucide="x" class="w-5 h-5"></i>
            </div>
            <p class="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Wrong</p>
            <h4 class="text-3xl font-extrabold text-red-400">${result.totals.wrong}</h4>
        </div>
        <div class="bg-slate-900/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-800 text-center hover:bg-slate-800/50 transition-all col-span-2 md:col-span-1">
            <div class="w-10 h-10 bg-slate-800 rounded-full flex items-center justify-center text-slate-400 mx-auto mb-3">
                <i data-lucide="clock" class="w-5 h-5"></i>
            </div>
            <p class="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Skipped</p>
            <h4 class="text-3xl font-extrabold text-slate-500">${result.totals.skipped}</h4>
        </div>
    `;

    // Subjects
    resultsSubjects.innerHTML = '';
    Object.entries(result.subjectSummary).forEach(([sub, stats]) => {
        const card = document.createElement('div');
        card.className = "bg-slate-900/50 backdrop-blur-sm p-6 rounded-3xl shadow-xl border border-slate-800 space-y-4 hover:border-indigo-500/30 transition-all";
        card.innerHTML = `
            <div class="flex justify-between items-center">
                <h4 class="font-bold text-white text-lg">${sub}</h4>
                <div class="flex flex-col items-end">
                    <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">${stats.marks} Points</span>
                    <span class="text-[10px] text-indigo-400 font-bold">${((stats.correct/stats.total)*100).toFixed(0)}% Score</span>
                </div>
            </div>
            <div class="grid grid-cols-4 gap-2 text-center bg-slate-950/50 p-3 rounded-2xl border border-slate-800/50">
                <div class="flex flex-col">
                    <span class="text-xs font-bold text-emerald-400">${stats.correct}</span>
                    <span class="text-[8px] text-slate-600 uppercase">Correct</span>
                </div>
                <div class="flex flex-col">
                    <span class="text-xs font-bold text-red-400">${stats.wrong}</span>
                    <span class="text-[8px] text-slate-600 uppercase">Wrong</span>
                </div>
                <div class="flex flex-col">
                    <span class="text-xs font-bold text-slate-500">${stats.skipped}</span>
                    <span class="text-[8px] text-slate-600 uppercase">Skip</span>
                </div>
                <div class="flex flex-col">
                    <span class="text-xs font-bold text-white">${stats.total}</span>
                    <span class="text-[8px] text-slate-600 uppercase">Total</span>
                </div>
            </div>
            <div class="space-y-2">
                 <div class="flex justify-between text-[10px] font-bold text-slate-500">
                    <span>Performance</span>
                    <span>${stats.correct}/${stats.total}</span>
                </div>
                <div class="h-2 w-full bg-slate-800 rounded-full overflow-hidden flex">
                    <div class="h-full bg-emerald-500" style="width: ${(stats.correct/stats.total)*100}%"></div>
                    <div class="h-full bg-red-500" style="width: ${(stats.wrong/stats.total)*100}%"></div>
                </div>
            </div>
        `;
        resultsSubjects.appendChild(card);
    });

    // Review List
    resultsReviewList.innerHTML = '';
    result.review.forEach(rev => {
        const row = document.createElement('div');
        row.className = "p-4 flex items-center justify-between text-sm group hover:bg-slate-800/30 transition-all";
        const statusColor = rev.status === 'Correct' ? 'text-emerald-400' : rev.status === 'Wrong' ? 'text-red-400' : 'text-slate-500';
        row.innerHTML = `
            <div class="flex items-center gap-4">
                <span class="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-slate-400 group-hover:border-indigo-500/30 group-hover:text-indigo-400 transition-all">${rev.questionNo}</span>
                <div class="flex flex-col">
                    <span class="text-white font-semibold">Marked: ${rev.marked || 'Skipped'}</span>
                    <span class="text-[10px] text-slate-500 uppercase font-bold tracking-wider">${rev.subject}</span>
                </div>
            </div>
            <div class="hidden md:flex flex-col items-center">
                 <span class="text-[10px] text-slate-500 uppercase font-bold mb-1">Correct Answer</span>
                 <span class="font-bold text-emerald-400 bg-emerald-400/10 px-3 py-1 rounded-full text-xs">${rev.correct}</span>
            </div>
            <div class="flex items-center gap-6">
                <div class="text-right">
                    <span class="block font-bold ${statusColor}">${rev.status}</span>
                    <span class="text-[10px] font-mono text-slate-500">${rev.marksAwarded > 0 ? '+' : ''}${rev.marksAwarded} Marks</span>
                </div>
                <div class="p-2 rounded-full ${rev.status === 'Correct' ? 'bg-emerald-500/10 text-emerald-400' : rev.status === 'Wrong' ? 'bg-red-500/10 text-red-400' : 'bg-slate-800 text-slate-600'}">
                    <i data-lucide="${rev.status === 'Correct' ? 'check' : rev.status === 'Wrong' ? 'x' : 'minus'}" class="w-4 h-4"></i>
                </div>
            </div>
        `;
        resultsReviewList.appendChild(row);
    });

    resultsToHomeBtn.onclick = () => switchView('dashboard');
    
    exportCsvBtn.onclick = () => {
        const rows = [
            ["Question No", "Subject", "Marked Answer", "Correct Answer", "Status", "Marks Awarded"],
            ...result.review.map(r => [r.questionNo, r.subject, r.marked, r.correct, r.status, r.marksAwarded])
        ];
        const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.join(",")).join("\n");
        const link = document.createElement("a");
        link.setAttribute("href", encodeURI(csvContent));
        link.setAttribute("download", `result_${result.examId}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    createIcons({ 
        icons: { BarChart3, CheckCircle2, Check, X, Clock, FileSpreadsheet, Minus },
        nameAttr: 'data-lucide'
    });
}

// --- ACTIVE USERS & STATUS ---

function trackActiveStudent(change: number) {
    updateDoc(doc(db, 'status', 'global'), {
        activeStudents: increment(change)
    });
}

function listenToActiveStudents() {
    onSnapshot(doc(db, 'status', 'global'), (docSnap) => {
        if (docSnap.exists()) {
            const count = docSnap.data().activeStudents || 0;
            studentCount.textContent = String(count);
            activeCount.classList.remove('hidden');
        }
    });
}

// Prevent accidental refresh
window.onbeforeunload = (e) => {
    if (viewExam.classList.contains('hidden')) return;
    e.preventDefault();
    e.returnValue = '';
};

// Global Status Initialization
async function initGlobalStatus() {
    const statusRef = doc(db, 'status', 'global');
    const snap = await getDoc(statusRef);
    if (!snap.exists()) {
        await setDoc(statusRef, { activeStudents: 0 });
    }
}

// Initial Run
initGlobalStatus();
createIcons({ 
    icons: { GraduationCap, Settings, Search, ArrowLeft, Download, Plus, UploadCloud, ChevronRight, List, CheckCircle2, Clock, Check, X, PartyPopper, BarChart3, ListChecks, FileSpreadsheet },
    nameAttr: 'data-lucide'
});
