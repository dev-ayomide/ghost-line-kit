#!/usr/bin/env bash
# Deletes everything infra/deploy.sh created. Owned by Claude Code.
set -uo pipefail
REGION="${AWS_REGION:-us-east-1}"; NAME="${GHOSTLINE_NAME:-ghostline-handset}"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
BUCKET="${NAME}-web-${ACCOUNT}"; export AWS_PAGER=""
DIST_ID="$(aws cloudfront list-distributions --query "DistributionList.Items[?Comment=='${NAME}'].Id | [0]" --output text)"
if [ -n "$DIST_ID" ] && [ "$DIST_ID" != "None" ]; then
  ETAG="$(aws cloudfront get-distribution-config --id "$DIST_ID" --query ETag --output text)"
  aws cloudfront get-distribution-config --id "$DIST_ID" --query DistributionConfig > /tmp/gl-dist.json
  python3 - <<'PY'
import json;p='/tmp/gl-dist.json';d=json.load(open(p));d['Enabled']=False;json.dump(d,open(p,'w'))
PY
  aws cloudfront update-distribution --id "$DIST_ID" --if-match "$ETAG" --distribution-config file:///tmp/gl-dist.json >/dev/null
  aws cloudfront wait distribution-deployed --id "$DIST_ID"
  ETAG="$(aws cloudfront get-distribution-config --id "$DIST_ID" --query ETag --output text)"
  aws cloudfront delete-distribution --id "$DIST_ID" --if-match "$ETAG"
fi
for oac in $(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='${NAME}-oac'].Id" --output text); do
  E="$(aws cloudfront get-origin-access-control --id "$oac" --query ETag --output text)"; aws cloudfront delete-origin-access-control --id "$oac" --if-match "$E"; done
aws s3 rb "s3://$BUCKET" --force
aws lambda delete-function-url-config --function-name "${NAME}-api" --region "$REGION"
aws lambda delete-function --function-name "${NAME}-api" --region "$REGION"
aws iam delete-role-policy --role-name "${NAME}-lambda-role" --policy-name store-access
aws iam detach-role-policy --role-name "${NAME}-lambda-role" --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
aws iam delete-role --role-name "${NAME}-lambda-role"
aws dynamodb delete-table --table-name "${NAME}-store" --region "$REGION" >/dev/null
echo "Teardown finished."
