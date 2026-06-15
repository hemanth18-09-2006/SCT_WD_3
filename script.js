// Configuration Setup
const GROQ_API_KEY = "YOUR_GROQ_API_KEY"; 

let quizData = []; 
let currentQuestionIndex = 0;
let userSelections = {}; // Remembers choices: { questionIndex: [Selected Strings] }

// Gather DOM Elements
const startScreen = document.getElementById('start-screen');
const quizScreen = document.getElementById('quiz-screen');
const resultScreen = document.getElementById('result-screen');
const startBtn = document.getElementById('start-btn');
const prevBtn = document.getElementById('prev-btn');
const actionBtn = document.getElementById('action-btn');
const restartBtn = document.getElementById('restart-btn');
const questionContainer = document.getElementById('question-container');
const progressText = document.getElementById('progress');
const progressFill = document.getElementById('progress-fill');
const finalScore = document.getElementById('final-score');
const totalScore = document.getElementById('total-score');
const feedbackText = document.getElementById('feedback-text');
const topicInput = document.getElementById('quiz-topic');
const statusText = document.getElementById('mode-status');

// Setup Boot Notifications


startBtn.addEventListener('click', handleStartClick);
prevBtn.addEventListener('click', handlePrevious);
actionBtn.addEventListener('click', handleActionClick);
restartBtn.addEventListener('click', restartQuiz);

async function handleStartClick() {
    const topic = topicInput.value.trim();
    if (!topic) return alert("Please enter a topic first!");
    if (!GROQ_API_KEY || GROQ_API_KEY.includes("YOUR_GROQ_API_KEY")) {
        return alert("Please configure your correct Groq API Token inside script.js!");
    }

    startBtn.innerText = "Generating 10 Questions...";
    startBtn.disabled = true;

    try {
        quizData = await fetchQuestionsFromGroq(topic);
        
        if (quizData && quizData.length === 10) {
            startScreen.classList.remove('active');
            quizScreen.classList.add('active');
            currentQuestionIndex = 0;
            userSelections = {}; // reset selections
            loadQuestion();
        } else {
            throw new Error("The API did not return exactly 10 questions.");
        }
    } catch (error) {
        console.error("API Processing Fault:", error);
        alert("Error communicating with Groq. Make sure you use a local web server (Live Server) to open files!");
        resetStartButton();
    }
}

function resetStartButton() {
    startBtn.innerText = "Generate AI Quiz";
    startBtn.disabled = false;
}

async function fetchQuestionsFromGroq(topic) {
    const systemPrompt = `You are a strict JSON-only quiz generation engine. Generate a quiz with exactly 10 elements about the user's requested topic.
    You must include exactly: seven (7) "single" choice questions, and three (3) "multiple" choice questions.
    
    CRITICAL RULE: Do not include meta-instructions like "(Select all that apply)", "(Choose two)", or hint details inside the question text string. Keep the question clean and straightforward.
    
    Return exclusively a valid JSON object formatted exactly matching this architecture schema definition, without markdown or codeblock wrappers:
    {
      "quiz": [
        {
          "type": "single",
          "question": "What is the capital of France?",
          "options": ["London", "Paris", "Berlin", "Madrid"],
          "answer": "Paris"
        },
        {
          "type": "multiple",
          "question": "Which of these elements are noble gases?",
          "options": ["Oxygen", "Helium", "Neon", "Nitrogen"],
          "answer": ["Helium", "Neon"]
        }
      ]
    }`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${GROQ_API_KEY}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: "llama-3.3-70b-versatile", 
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `Generate a clean 10-question quiz (7 single-choice, 3 multi-select) about: ${topic}` }
            ],
            temperature: 0.5,
            response_format: { type: "json_object" }
        })
    });

    if (!response.ok) throw new Error(`HTTP network processing error: ${response.status}`);

    const data = await response.json();
    const parsedObject = JSON.parse(data.choices[0].message.content);
    return parsedObject.quiz;
}

function loadQuestion() {
    questionContainer.innerHTML = "";
    let currentQuestion = quizData[currentQuestionIndex];
    
    // UI Progress Computations
    progressText.innerText = `Question ${currentQuestionIndex + 1} of ${quizData.length}`;
    progressFill.style.width = `${((currentQuestionIndex + 1) / quizData.length) * 100}%`;

    // Inject Question Title
    const questionEl = document.createElement('div');
    questionEl.classList.add('question-text');
    questionEl.innerText = currentQuestion.question;
    questionContainer.appendChild(questionEl);

    // Conditional layout rendering
    if (currentQuestion.type === "single") {
        renderOptions(currentQuestion.options, "radio");
    } else if (currentQuestion.type === "multiple") {
        renderOptions(currentQuestion.options, "checkbox");
    }

    // Restore previous selections if they exist
    restoreSavedSelections();

    // Adjust visibility/styling of navigation controls
    if (currentQuestionIndex === 0) {
        prevBtn.classList.add('hidden');
    } else {
        prevBtn.classList.remove('hidden');
    }

    if (currentQuestionIndex === quizData.length - 1) {
        actionBtn.innerText = "Submit Quiz";
        actionBtn.classList.add('btn-submit');
    } else {
        actionBtn.innerText = "Next Question";
        actionBtn.classList.remove('btn-submit');
    }
}

function renderOptions(options, inputType) {
    const ul = document.createElement('ul');
    ul.classList.add('options-list');

    options.forEach((option) => {
        const li = document.createElement('li');
        li.classList.add('option-item');
        li.innerHTML = `
            <label>
                <input type="${inputType}" name="quiz-option" value="${option}">
                ${option}
            </label>
        `;
        ul.appendChild(li);
    });
    questionContainer.appendChild(ul);
}

function saveCurrentSelections() {
    const checkedInputs = document.querySelectorAll('input[name="quiz-option"]:checked');
    // Save current user answers as an array, or an empty array if left unselected
    userSelections[currentQuestionIndex] = Array.from(checkedInputs).map(i => i.value);
}

function restoreSavedSelections() {
    const saved = userSelections[currentQuestionIndex];
    if (saved) {
        saved.forEach(value => {
            const input = document.querySelector(`input[name="quiz-option"][value="${value}"]`);
            if (input) input.checked = true;
        });
    }
}

function handleActionClick() {
    // Automatically save selections (even if empty) and advance directly
    saveCurrentSelections();

    if (currentQuestionIndex < quizData.length - 1) {
        currentQuestionIndex++;
        loadQuestion();
    } else {
        calculateAndShowResults();
    }
}

function handlePrevious() {
    // Save current selections (even if empty) when returning to previous slides
    saveCurrentSelections();
    if (currentQuestionIndex > 0) {
        currentQuestionIndex--;
        loadQuestion();
    }
}

function calculateAndShowResults() {
    let finalCalculatedScore = 0;

    quizData.forEach((question, index) => {
        const userAnswers = userSelections[index] || [];
        
        if (question.type === "single") {
            if (userAnswers.length > 0 && userAnswers[0] === question.answer) finalCalculatedScore++;
        } else if (question.type === "multiple") {
            const matches = userAnswers.length === question.answer.length && 
                            userAnswers.every(val => question.answer.includes(val));
            if (matches) finalCalculatedScore++;
        }
    });

    quizScreen.classList.remove('active');
    resultScreen.classList.add('active');
    
    finalScore.innerText = finalCalculatedScore;
    totalScore.innerText = quizData.length;

    const percentage = (finalCalculatedScore / quizData.length) * 100;
    if (percentage === 100) {
        feedbackText.innerText = "Flawless performance! Perfect 10/10.";
    } else if (percentage >= 70) {
        feedbackText.innerText = "Excellent work! You scored highly.";
    } else if (percentage >= 50) {
        feedbackText.innerText = "Nice job, you passed!";
    } else {
        feedbackText.innerText = "Keep studying! Try a different topic.";
    }
}

function restartQuiz() {
    resultScreen.classList.remove('active');
    startScreen.classList.add('active');
    resetStartButton();
    topicInput.value = "";
}