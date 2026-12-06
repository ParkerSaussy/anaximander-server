module.exports = {
  apps: [{
    name: 'anaximander-server',
    // Keep PM2's working directory stable while the current release changes.
    cwd: `${process.env.HOME}/anaximander-server/current`,
    script: './index.js',
    // Load the instance-local configuration before the application starts.
    node_args: `--env-file=${process.env.HOME}/anaximander-server/.env`,
  }],
};
