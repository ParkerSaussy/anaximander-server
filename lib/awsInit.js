const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");
const path = require("path");
const dotenv = require("dotenv");

async function initializeAWSSecrets() {
    // These environemnt variables are set by AWS when running on an EC2 instance. If they are not present, we assume we are running locally. 
    const isAwsEnvironment = process.env.IS_ENVIRONMENT === "aws-ec2";

    if (isAwsEnvironment) { 
        // Initialize AWS Secrets Manager client and retrieve secrets
        /* TODO */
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