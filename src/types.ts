export interface Exam {
    id: string;
    name: string;
    duration: number;
    createdAt: any;
    active: boolean;
    createdBy: string;
    questionCount?: number;
}

export interface Question {
    id: string;
    examId: string;
    subject: string;
    questionNo: number;
    correctAnswer: string;
    marks: number;
    negative: number;
}

export interface Attempt {
    id: string;
    examId: string;
    studentId: string;
    studentName: string;
    answers: Record<string, string>; // questionId -> answer
    startedAt: any;
    submittedAt: any | null;
}

export interface Result {
    id: string;
    examId: string;
    studentId: string;
    totals: {
        correct: number;
        wrong: number;
        skipped: number;
        totalMarks: number;
        accuracy: number;
        totalQuestions: number;
    };
    subjectSummary: Record<string, {
        correct: number;
        wrong: number;
        skipped: number;
        marks: number;
        total: number;
    }>;
    review: Array<{
        questionNo: number;
        subject: string;
        marked: string;
        correct: string;
        status: 'Correct' | 'Wrong' | 'Skipped';
        marksAwarded: number;
    }>;
    submittedAt: any;
}
