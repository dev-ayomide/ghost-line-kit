#!/usr/bin/env bash
# Deploys the Phantom Handset demo to AWS: S3 + CloudFront (web), Lambda Function URL (API), DynamoDB (state).
# Owned by Claude Code. Idempotent: safe to run again to ship a new build. Teardown: infra/teardown.sh.
# Needs: aws CLI with credentials, node, corepack pnpm. Region and names can be overridden with env vars.
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
NAME="${GHOSTLINE_NAME:-ghostline-handset}"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
BUCKET="${NAME}-web-${ACCOUNT}"
TABLE="${NAME}-store"
ROLE="${NAME}-lambda-role"
FN="${NAME}-api"
TAGS="Key=project,Value=ghost-line-kit"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PAGER=""

echo "== 1/7 build"
(cd "$ROOT" && corepack pnpm --filter phantom-handset build)
(cd "$ROOT/phantom-handset" && corepack pnpm exec vite build --config vite.lambda.config.ts)
rm -f "$ROOT/infra/function.zip"
(cd "$ROOT/infra/dist" && zip -qr ../function.zip .)

echo "== 2/7 dynamodb table $TABLE"
if ! aws dynamodb describe-table --table-name "$TABLE" --region "$REGION" >/dev/null 2>&1; then
  aws dynamodb create-table --table-name "$TABLE" --region "$REGION" \
    --attribute-definitions AttributeName=pk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH --billing-mode PAY_PER_REQUEST \
    --tags $TAGS >/dev/null
  aws dynamodb wait table-exists --table-name "$TABLE" --region "$REGION"
fi
TABLE_ARN="arn:aws:dynamodb:${REGION}:${ACCOUNT}:table/${TABLE}"

echo "== 3/7 iam role $ROLE"
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --tags $TAGS \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  aws iam attach-role-policy --role-name "$ROLE" --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
  sleep 10
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name store-access --policy-document \
  "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":[\"dynamodb:GetItem\",\"dynamodb:PutItem\",\"dynamodb:DeleteItem\"],\"Resource\":\"${TABLE_ARN}\"}]}"
ROLE_ARN="$(aws iam get-role --role-name "$ROLE" --query Role.Arn --output text)"

echo "== 4/7 lambda $FN"
# Africa's Talking sandbox settings come from the gitignored .env and are never printed.
# WEBHOOK_SECRET is generated into .env once if it is empty. Only the sandbox username is accepted.
ENVFILE="$(mktemp)"
ROOT="$ROOT" TABLE="$TABLE" ENVFILE="$ENVFILE" python3 - <<'PY'
import json, os, secrets, re
root = os.environ["ROOT"]
path = os.path.join(root, ".env")
vals = {}
lines = []
if os.path.exists(path):
    lines = open(path).read().splitlines()
    for ln in lines:
        m = re.match(r"^([A-Z0-9_]+)=(.*)$", ln)
        if m:
            vals[m.group(1)] = m.group(2).strip().strip('"').strip("'")
if os.path.exists(path) and not vals.get("WEBHOOK_SECRET"):
    new = secrets.token_urlsafe(32)
    vals["WEBHOOK_SECRET"] = new
    out, done = [], False
    for ln in lines:
        if ln.startswith("WEBHOOK_SECRET="):
            out.append("WEBHOOK_SECRET=" + new); done = True
        else:
            out.append(ln)
    if not done:
        out.append("WEBHOOK_SECRET=" + new)
    open(path, "w").write("\n".join(out) + "\n")
env = {"HANDSET_STORE": "dynamo", "DYNAMO_TABLE_NAME": os.environ["TABLE"], "NODE_ENV": "production"}
if vals.get("AT_USERNAME") == "sandbox" and vals.get("AT_API_KEY") and vals.get("WEBHOOK_SECRET"):
    for k in ("AT_USERNAME", "AT_API_KEY", "AT_SHORTCODE", "WEBHOOK_SECRET", "USSD_CODE_OJA_GHOST", "USSD_CODE_BLACKOUT_LINE"):
        if vals.get(k):
            env[k] = vals[k]
    print("webhook env: sandbox settings found, passing to the function (values not shown)")
else:
    print("webhook env: no sandbox key in .env, webhooks stay off")
json.dump({"Variables": env}, open(os.environ["ENVFILE"], "w"))
PY
ENVV="file://${ENVFILE}"
if aws lambda get-function --function-name "$FN" --region "$REGION" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$FN" --region "$REGION" --zip-file "fileb://$ROOT/infra/function.zip" >/dev/null
  aws lambda wait function-updated --function-name "$FN" --region "$REGION"
  aws lambda update-function-configuration --function-name "$FN" --region "$REGION" --environment "$ENVV" >/dev/null
else
  aws lambda create-function --function-name "$FN" --region "$REGION" --runtime nodejs22.x \
    --handler index.handler --role "$ROLE_ARN" --timeout 15 --memory-size 512 \
    --zip-file "fileb://$ROOT/infra/function.zip" --environment "$ENVV" --tags project=ghost-line-kit >/dev/null
  aws lambda wait function-active --function-name "$FN" --region "$REGION"
  aws lambda create-function-url-config --function-name "$FN" --region "$REGION" --auth-type NONE >/dev/null
  aws lambda add-permission --function-name "$FN" --region "$REGION" --statement-id url-public \
    --action lambda:InvokeFunctionUrl --principal '*' --function-url-auth-type NONE >/dev/null
  aws lambda add-permission --function-name "$FN" --region "$REGION" --statement-id invoke-public \
    --action lambda:InvokeFunction --principal '*' --invoked-via-function-url >/dev/null 2>&1 || true
fi
FN_URL="$(aws lambda get-function-url-config --function-name "$FN" --region "$REGION" --query FunctionUrl --output text)"
FN_HOST="${FN_URL#https://}"; FN_HOST="${FN_HOST%/}"

echo "== 5/7 s3 bucket $BUCKET"
if ! aws s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  if [ "$REGION" = "us-east-1" ]; then aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" >/dev/null
  else aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" --create-bucket-configuration LocationConstraint="$REGION" >/dev/null; fi
  aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-tagging --bucket "$BUCKET" --tagging 'TagSet=[{Key=project,Value=ghost-line-kit}]'
fi
aws s3 sync "$ROOT/phantom-handset/dist" "s3://$BUCKET" --delete --only-show-errors \
  --cache-control "public,max-age=300"
aws s3 cp "s3://$BUCKET/index.html" "s3://$BUCKET/index.html" --metadata-directive REPLACE \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8" --only-show-errors

echo "== 6/7 cloudfront"
DIST_ID="$(aws cloudfront list-distributions --query "DistributionList.Items[?Comment=='${NAME}'].Id | [0]" --output text 2>/dev/null || true)"
if [ -z "$DIST_ID" ] || [ "$DIST_ID" = "None" ]; then
  OAC_ID="$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='${NAME}-oac'].Id | [0]" --output text)"
  if [ -z "$OAC_ID" ] || [ "$OAC_ID" = "None" ]; then
    OAC_ID="$(aws cloudfront create-origin-access-control --origin-access-control-config \
      "Name=${NAME}-oac,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3" \
      --query OriginAccessControl.Id --output text)"
  fi
  CFG="$(mktemp)"
  cat > "$CFG" <<JSON
{
  "CallerReference": "${NAME}-$(date +%s)",
  "Comment": "${NAME}",
  "Enabled": true,
  "DefaultRootObject": "index.html",
  "PriceClass": "PriceClass_100",
  "HttpVersion": "http2and3",
  "Origins": { "Quantity": 2, "Items": [
    { "Id": "web", "DomainName": "${BUCKET}.s3.${REGION}.amazonaws.com",
      "S3OriginConfig": { "OriginAccessIdentity": "" }, "OriginAccessControlId": "${OAC_ID}" },
    { "Id": "api", "DomainName": "${FN_HOST}",
      "CustomOriginConfig": { "HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only",
        "OriginSslProtocols": { "Quantity": 1, "Items": ["TLSv1.2"] } } }
  ]},
  "DefaultCacheBehavior": { "TargetOriginId": "web", "ViewerProtocolPolicy": "redirect-to-https",
    "AllowedMethods": { "Quantity": 2, "Items": ["GET","HEAD"], "CachedMethods": { "Quantity": 2, "Items": ["GET","HEAD"] } },
    "Compress": true, "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6" },
  "CacheBehaviors": { "Quantity": 1, "Items": [
    { "PathPattern": "/api/*", "TargetOriginId": "api", "ViewerProtocolPolicy": "https-only",
      "AllowedMethods": { "Quantity": 7, "Items": ["GET","HEAD","OPTIONS","PUT","POST","PATCH","DELETE"],
        "CachedMethods": { "Quantity": 2, "Items": ["GET","HEAD"] } },
      "Compress": true, "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",
      "OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac" }
  ]},
  "CustomErrorResponses": { "Quantity": 1, "Items": [
    { "ErrorCode": 403, "ResponsePagePath": "/index.html", "ResponseCode": "200", "ErrorCachingMinTTL": 10 } ]}
}
JSON
  DIST_JSON="$(aws cloudfront create-distribution-with-tags --distribution-config-with-tags \
    "{\"DistributionConfig\": $(cat "$CFG"), \"Tags\": {\"Items\": [{\"Key\":\"project\",\"Value\":\"ghost-line-kit\"}]}}")"
  DIST_ID="$(echo "$DIST_JSON" | python3 -c 'import sys,json;print(json.load(sys.stdin)["Distribution"]["Id"])')"
  rm -f "$CFG"
fi
DIST_ARN="arn:aws:cloudfront::${ACCOUNT}:distribution/${DIST_ID}"
aws s3api put-bucket-policy --bucket "$BUCKET" --policy \
  "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"cf\",\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"cloudfront.amazonaws.com\"},\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::${BUCKET}/*\",\"Condition\":{\"StringEquals\":{\"AWS:SourceArn\":\"${DIST_ARN}\"}}}]}"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" >/dev/null

DOMAIN="$(aws cloudfront get-distribution --id "$DIST_ID" --query Distribution.DomainName --output text)"
echo "== 7/7 done"
echo "Live URL: https://${DOMAIN}/   (CloudFront may take a few minutes to finish deploying)"
echo "$DOMAIN" > "$ROOT/infra/.live-domain"
rm -f "$ENVFILE"
echo "Africa's Talking callbacks (sandbox). Append ?secret=<WEBHOOK_SECRET from your .env>:"
echo "  SMS : https://${FN_HOST}/hook/sms/oja-ghost   and   /hook/sms/blackout-line"
echo "  USSD: https://${FN_HOST}/hook/ussd/oja-ghost  and   /hook/ussd/blackout-line"
