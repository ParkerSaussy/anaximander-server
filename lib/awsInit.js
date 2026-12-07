const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");
const path = require("path");
const dotenv = require("dotenv");

async function initializeAWSSecrets() {
    // These environemnt variables are set by AWS when running on an EC2 instance. If they are not present, we assume we are running locally. 
    const isAwsEnvironment = process.env.IS_ENVIRONMENT === "aws-ec2";
    const awsSecretId = "anaximander-server"; // Hardcoding

    if (isAwsEnvironment) { 
        // Initialize AWS Secrets Manager client and retrieve secrets
        // Should always be us-west-1 for this environment.
        const client = new SecretsManagerClient({ region: process.env.SECRETS_REGION || "us-west-1" });

        try {
            const response = await client.send(
                new GetSecretValueCommand({ SecretId: awsSecretId })
            );
            if (response.SecretString) {
                // Load secrets into environment variables once pulled from AWS Secrets Manager
                const secrets = JSON.parse(response.SecretString);
                for (const [key, value] of Object.entries(secrets)) {
                    process.env[key] = value;
                }
                console.log(`✅ AWS Secrets loaded successfully into process.env`);
            }
        } catch (error) {
            console.error("❌ Failed to initialize AWS secrets:", error);
            throw error;
        }
    } else {
        console.log("ℹ️ Not running on AWS EC2, skipping secret loading.");

        // Load local .env file for development if not running in AWS environment
        console.log("ℹ️ Loading local .env file for development.");
        const envPath = path.resolve(__dirname, "..", ".env");
        const result = dotenv.config({ path: envPath });
        if (result.error) {
            throw result.error;
        }
    }
}

module.exports = { initializeAWSSecrets };