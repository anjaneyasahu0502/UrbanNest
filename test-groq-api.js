const path = require('node:path');
const dotenvPath = require.resolve('dotenv', { paths: [path.join(__dirname, 'backend')] });
const dotenvConfig = require(dotenvPath).config({ path: path.join(__dirname, 'backend', '.env') });
for (const name of ['GROQ_API_KEY', 'GROQ_MODEL']) {
  if (dotenvConfig.parsed && Object.prototype.hasOwnProperty.call(dotenvConfig.parsed, name)) {
    process.env[name] = dotenvConfig.parsed[name];
  }
}
const Groq = require(require.resolve('groq-sdk', { paths: [path.join(__dirname, 'backend')] }));

async function testGroqAPI() {
  console.log('\n🚀 Testing Groq API Connection for Sahayata Chatbot\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Check if API key is configured
  if (!process.env.GROQ_API_KEY) {
    console.log('❌ GROQ_API_KEY is not configured in .env file');
    console.log('   Please add your Groq API key to continue.\n');
    console.log('   Get one free at: https://console.groq.com/\n');
    return;
  }

  console.log('✓ GROQ_API_KEY found');
  console.log(`✓ Model: ${process.env.GROQ_MODEL || 'openai/gpt-oss-120b'}\n`);

  try {
    console.log('📡 Sending test request to Groq API...\n');

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const completion = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      messages: [
        {
          role: 'system',
          content: 'You are Sahayata, a helpful AI assistant for UrbanNest - India\'s urban accommodation platform.'
        },
        {
          role: 'user',
          content: 'Say "Namaste! I am working correctly with Groq API." in a friendly way.'
        }
      ],
      temperature: 0.7,
      max_tokens: 100
    });

    const aiResponse = completion.choices[0]?.message?.content;

    console.log('✅ SUCCESS! Groq API is working correctly.\n');
    console.log('Response from Sahayata:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(aiResponse);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    // Show usage stats
    if (completion.usage) {
      console.log('📊 Token Usage:');
      console.log(`   Prompt tokens: ${completion.usage.prompt_tokens}`);
      console.log(`   Completion tokens: ${completion.usage.completion_tokens}`);
      console.log(`   Total tokens: ${completion.usage.total_tokens}\n`);
    }
    
    console.log('🎉 Your Sahayata chatbot is ready to use!\n');
    console.log('💡 Start your server: npm start');
    console.log('🌐 Visit: http://localhost:8080/sahayata\n');

  } catch (error) {
    console.log('❌ Error:', error.message);
    console.log('\n');

    if (error.status) {
      console.log(`Groq API status: ${error.status}`);
      console.log('Groq API error:', error.error || error.message);
    }
    
    if (error.message.includes('fetch') || error.name === 'APIConnectionError') {
      console.log('💡 Solution: Check your internet connection.\n');
    } else {
      console.log('💡 Solution: Check the error details above.\n');
    }
  }
}

testGroqAPI();
