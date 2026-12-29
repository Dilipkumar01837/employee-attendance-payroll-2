AWS PAYROLL DEPLOYMENT GUIDE



1\. PREREQUISITES

\- AWS EC2 Linux instance

\- Docker installed

\- Docker Compose installed

\- Git installed



2\. COPY THE PAYROLL PROJECT

Copy or clone the Payroll-Cloud project into:

/opt/payroll-cloud



3\. RUN THE DEPLOYMENT SCRIPT



Make the script executable:

chmod +x aws/deploy.sh



Run:

./aws/deploy.sh



4\. VERIFY DEPLOYMENT



Check running containers:

docker compose ps



Check container logs:

docker compose logs

