#!/usr/bin/env node

/**
 * Blanket Run - CDK App Entry Point
 * Deploys the entire infrastructure stack.
 */

import * as cdk from 'aws-cdk-lib';
import { BlanketRunStack } from '../lib/blanket-run-stack';
import * as dotenv from 'dotenv';

dotenv.config();

const app = new cdk.App();

const stage = process.env.STAGE || 'dev';

new BlanketRunStack(app, `BlanketRun-${stage}-Stack`, {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'ap-south-1',
  },
  stage,
  description: 'Infrastructure stack for Blanket Run - volunteer coordination system',
});

app.synth();