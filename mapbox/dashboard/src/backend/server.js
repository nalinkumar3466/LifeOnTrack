const express = require("express");
const bodyParser = require("body-parser");
const twilio = require("twilio");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = 5000;

// Enable CORS for your React app's domain
app.use(cors());
app.use(bodyParser.json());

// Twilio credentials from environment variables
const accountSid = process.env.TWILIO_ACCOUNT_SID;
/**
 * The authentication token used for accessing secure resources.
 * 
 * @constant {string} authToken - The token retrieved from environment variables.
 */
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

const client = twilio(accountSid, authToken);

app.post("/send-sms", async (req, res) => {
    const { to, message } = req.body;

    try {
        const twilioMessage = await client.messages.create({
            body: message,
            from: twilioPhoneNumber,
            to: to
        });

        console.log('Message sent successfully:', twilioMessage.sid);
        res.status(200).json({ 
            success: true, 
            messageId: twilioMessage.sid 
        });
    } catch (error) {
        console.error('Error sending message:', error);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});