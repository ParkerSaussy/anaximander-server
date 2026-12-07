module.exports = {
  apps: [{
    name: 'anaximander-server',
    // Keep PM2's working directory stable while the current release changes.
    // cwd: `${process.env.HOME}/anaximander-server/current`,
    script: './index.js',
    // Load the instance-local configuration before the application starts.
    // node_args: `--env-file=${process.env.HOME}/anaximander-server/.env`,
    // interpreter: "/home/ubuntu/.nvm/versions/node/v24.18.0/bin/node",
    kill_timeout: 30000,
    // These variables are injected automatically when you start/restart
    env: {
      IS_ENVIRONMENT: "aws-ec2"
    }
  }],
};

// Ported from another repo, commented unused or erroneous settings for this environment.