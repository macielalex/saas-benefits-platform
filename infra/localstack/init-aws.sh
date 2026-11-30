#!/bin/bash
# Provisiona buckets e filas SQS com DLQ (maxReceiveCount: 3) para core-service e billing-service.
set -euo pipefail

awslocal s3 mb s3://beneficiaries-imports >/dev/null

# create_queue_with_dlq <fila> <dlq>
create_queue_with_dlq() {
  local queue="$1" dlq="$2"
  awslocal sqs create-queue --queue-name "$dlq" >/dev/null
  local dlq_url dlq_arn attrs
  dlq_url=$(awslocal sqs get-queue-url --queue-name "$dlq" --query QueueUrl --output text)
  dlq_arn=$(awslocal sqs get-queue-attributes --queue-url "$dlq_url" --attribute-names QueueArn --query Attributes.QueueArn --output text)
  attrs=$(printf '{"VisibilityTimeout":"5","RedrivePolicy":"{\\"deadLetterTargetArn\\":\\"%s\\",\\"maxReceiveCount\\":\\"3\\"}"}' "$dlq_arn")
  awslocal sqs create-queue --queue-name "$queue" --attributes "$attrs" >/dev/null
}

create_queue_with_dlq beneficiaries-import beneficiaries-import-dlq
create_queue_with_dlq billing-events billing-events-dlq

echo "Bucket e filas de core-service e billing-service provisionados."
