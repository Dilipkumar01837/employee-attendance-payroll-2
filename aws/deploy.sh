#!/bin/bash
set -e

echo "Starting Payroll application deployment..."

PROJECT_DIR="/opt/payroll-cloud"

if [ ! -d "$PROJECT_DIR" ]; then
    echo "Payroll project directory not found: $PROJECT_DIR"
    exit 1
fi

cd "$PROJECT_DIR"

echo "Building and starting Payroll Docker container..."

docker compose up --build -d

echo "Checking container status..."
docker compose ps

echo "Payroll deployment command completed."