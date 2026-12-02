const Groq = require('groq-sdk');

function getGroqClient() {
    const apiKey = process.env.GROQ_API_KEY;
    return apiKey ? new Groq({ apiKey }) : null;
}

module.exports = getGroqClient;
