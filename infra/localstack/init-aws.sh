#!/bin/bash
# Provisiona bucket S3 e fila SQS com DLQ (maxReceiveCount: 3).
set -euo pipefail

awslocal s3 mb s3://beneficiaries-imports >/dev/null

awslocal sqs create-queue --queue-name beneficiaries-import-dlq >/dev/null
DLQ_URL=$(awslocal sqs get-queue-url --queue-name beneficiaries-import-dlq --query QueueUrl --output text)
DLQ_ARN=$(awslocal sqs get-queue-attributes --queue-url "$DLQ_URL" --attribute-names QueueArn --query Attributes.QueueArn --output text)

ATTRS=$(printf '{"VisibilityTimeout":"5","RedrivePolicy":"{\\"deadLetterTargetArn\\":\\"%s\\",\\"maxReceiveCount\\":\\"3\\"}"}' "$DLQ_ARN")
awslocal sqs create-queue --queue-name beneficiaries-import --attributes "$ATTRS" >/dev/null

echo "Bucket e filas do core-service provisionados."
