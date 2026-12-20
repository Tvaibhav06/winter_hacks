/**
 * Blanket Run - CDK Stack
 * Defines all AWS infrastructure for the application.
 */

import * as cdk from 'aws-cdk-lib';
import {
  Stack,
  StackProps,
  Duration,
  CfnOutput,
  RemovalPolicy,
  aws_dynamodb as ddb,
  aws_lambda as lambda,
  aws_apigatewayv2 as apigw,
  aws_apigatewayv2_authorizers as authorizers,
  aws_events as events,
  aws_events_targets as targets,
  aws_iam as iam,
  aws_cognito as cognito,
  aws_logs as logs,
} from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dotenv from 'dotenv';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
dotenv.config();

export interface BlanketRunStackProps extends StackProps {
  readonly stage?: string;
}

export class BlanketRunStack extends Stack {
  constructor(scope: Construct, id: string, props?: BlanketRunStackProps) {
    super(scope, id, props);

    const stage = props?.stage || 'dev';
    const tableNamePrefix = `BlanketRun${stage}`;

    // ============================================
    // DYNAMODB TABLES
    // ============================================

    // Users table
    const usersTable = new ddb.Table(this, 'UsersTable', {
      tableName: `${tableNamePrefix}Users`,
      partitionKey: { name: 'userId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN, // Preserve data on stack deletion
      stream: ddb.StreamViewType.NEW_AND_OLD_IMAGES,
    });

    // Collection points table
    const collectionPointsTable = new ddb.Table(this, 'CollectionPointsTable', {
      tableName: `${tableNamePrefix}CollectionPoints`,
      partitionKey: { name: 'cpId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Shelters table
    const sheltersTable = new ddb.Table(this, 'SheltersTable', {
      tableName: `${tableNamePrefix}Shelters`,
      partitionKey: { name: 'shelterId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Inventory lots table
    const inventoryLotsTable = new ddb.Table(this, 'InventoryLotsTable', {
      tableName: `${tableNamePrefix}InventoryLots`,
      partitionKey: { name: 'lotId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Shelter needs table with GSI
    const shelterNeedsTable = new ddb.Table(this, 'ShelterNeedsTable', {
      tableName: `${tableNamePrefix}ShelterNeeds`,
      partitionKey: { name: 'needId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    shelterNeedsTable.addGlobalSecondaryIndex({
      indexName: 'byShelter',
      partitionKey: { name: 'byShelter', type: ddb.AttributeType.STRING },
      sortKey: { name: 'byShelterSK', type: ddb.AttributeType.STRING },
    });

    // Claims table with GSIs
    const claimsTable = new ddb.Table(this, 'ClaimsTable', {
      tableName: `${tableNamePrefix}Claims`,
      partitionKey: { name: 'claimId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    claimsTable.addGlobalSecondaryIndex({
      indexName: 'byVolunteer',
      partitionKey: { name: 'byVolunteer', type: ddb.AttributeType.STRING },
      sortKey: { name: 'byVolunteerSK', type: ddb.AttributeType.STRING },
    });

    claimsTable.addGlobalSecondaryIndex({
      indexName: 'byNeed',
      partitionKey: { name: 'byNeed', type: ddb.AttributeType.STRING },
      sortKey: { name: 'byNeedSK', type: ddb.AttributeType.STRING },
    });

    // Active reservations table
    const activeReservationsTable = new ddb.Table(this, 'ActiveReservationsTable', {
      tableName: `${tableNamePrefix}ActiveReservations`,
      partitionKey: { name: 'lotId', type: ddb.AttributeType.STRING },
      sortKey: { name: 'reapAfterClaim', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Inventory events table
    const inventoryEventsTable = new ddb.Table(this, 'InventoryEventsTable', {
      tableName: `${tableNamePrefix}InventoryEvents`,
      partitionKey: { name: 'lotId', type: ddb.AttributeType.STRING },
      sortKey: { name: 'eventId', type: ddb.AttributeType.STRING },
      billingMode: ddb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.RETAIN,
      timeToLiveAttribute: 'ttl', // Optional, not used for core logic
    });

    // ============================================
    // COGNITO USER POOL
    // ============================================

    const userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `BlanketRun-${stage}-users`,
      selfSignUpEnabled: true,
      signInAliases: {
        email: true,
      },
      removalPolicy: RemovalPolicy.RETAIN,
      passwordPolicy: {
        minLength: 8,
        requireLowercase: false,
        requireUppercase: false,
        requireDigits: false,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
    });

    const userPoolClient = new cognito.UserPoolClient(this, 'UserPoolClient', {
      userPool,
      generateSecret: false,
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
    });

    // ============================================
    // API LAMBDAS
    // ============================================

    // API Lambda (router)
    const apiLambda = new NodejsFunction(this, 'ApiLambda', {
      functionName: `BlanketRun-${stage}-api`,
      entry: '../services/api/src/index.ts',
      runtime: lambda.Runtime.NODEJS_22_X,
      timeout: Duration.seconds(30),
      memorySize: 512,
      environment: {
        STAGE: stage,
        USERS_TABLE: usersTable.tableName,
        COLLECTION_POINTS_TABLE: collectionPointsTable.tableName,
        SHELTERS_TABLE: sheltersTable.tableName,
        INVENTORY_LOTS_TABLE: inventoryLotsTable.tableName,
        SHELTER_NEEDS_TABLE: shelterNeedsTable.tableName,
        CLAIMS_TABLE: claimsTable.tableName,
        ACTIVE_RESERVATIONS_TABLE: activeReservationsTable.tableName,
        INVENTORY_EVENTS_TABLE: inventoryEventsTable.tableName,
        COGNITO_USER_POOL_ID: userPool.userPoolId,
        COGNITO_USER_POOL_CLIENT_ID: userPoolClient.userPoolClientId,
      },
      bundling: {
        minify: true,
        sourceMap: true,
      },
    });

    // Reaper Lambda
    const reaperLambda = new NodejsFunction(this, 'ReaperLambda', {
      functionName: `BlanketRun-${stage}-reaper`,
      entry: '../services/reaper/src/index.ts',
      runtime: lambda.Runtime.NODEJS_22_X,
      timeout: Duration.seconds(30),
      memorySize: 256,
      environment: {
        STAGE: stage,
        USERS_TABLE: usersTable.tableName,
        CLAIMS_TABLE: claimsTable.tableName,
        ACTIVE_RESERVATIONS_TABLE: activeReservationsTable.tableName,
        INVENTORY_LOTS_TABLE: inventoryLotsTable.tableName,
        SHELTER_NEEDS_TABLE: shelterNeedsTable.tableName,
        INVENTORY_EVENTS_TABLE: inventoryEventsTable.tableName,
      },
      bundling: {
        minify: true,
        sourceMap: true,
      },
    });

    // ============================================
    // IAM ROLES & PERMISSIONS
    // ============================================

    // API Lambda policy
    usersTable.grantReadWriteData(apiLambda);
    collectionPointsTable.grantReadWriteData(apiLambda);
    sheltersTable.grantReadWriteData(apiLambda);
    inventoryLotsTable.grantReadWriteData(apiLambda);
    shelterNeedsTable.grantReadWriteData(apiLambda);
    claimsTable.grantReadWriteData(apiLambda);
    activeReservationsTable.grantReadWriteData(apiLambda);
    inventoryEventsTable.grantReadWriteData(apiLambda);

    // Reaper Lambda policy
    claimsTable.grantReadWriteData(reaperLambda);
    activeReservationsTable.grantReadWriteData(reaperLambda);
    inventoryLotsTable.grantReadWriteData(reaperLambda);
    shelterNeedsTable.grantReadWriteData(reaperLambda);
    inventoryEventsTable.grantReadWriteData(reaperLambda);

    // ============================================
    // API GATEWAY
    // ============================================

    const allowedOrigins = [
      'http://localhost:5173',
      ...(process.env.FRONTEND_ORIGIN ? [process.env.FRONTEND_ORIGIN] : []),
    ];

    const httpApi = new apigw.HttpApi(this, 'HttpApi', {
      apiName: `BlanketRun-${stage}-api`,
      corsPreflight: {
        allowOrigins: allowedOrigins,
        allowMethods: [
          apigw.CorsHttpMethod.GET,
          apigw.CorsHttpMethod.POST,
          apigw.CorsHttpMethod.PATCH,
          apigw.CorsHttpMethod.DELETE,
          apigw.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ['authorization', 'content-type', 'idempotency-key'],
      },
    });

    // JWT Authorizer
    const issuer = `https://cognito-idp.${this.region}.amazonaws.com/${userPool.userPoolId}`;

    const jwtAuthorizer = new authorizers.HttpJwtAuthorizer(
      'CognitoAuthorizer',
      issuer,
      {
        jwtAudience: [userPoolClient.userPoolClientId],
      }
    );

    // Lambda integration
    const lambdaIntegration = new HttpLambdaIntegration(
      'ApiLambdaIntegration',
      apiLambda
    );

    httpApi.addRoutes({
      path: '/api/v1/{proxy+}',
      methods: [
        apigw.HttpMethod.GET,
        apigw.HttpMethod.POST,
        apigw.HttpMethod.PATCH,
        apigw.HttpMethod.PUT,
        apigw.HttpMethod.DELETE,
      ],
      integration: lambdaIntegration,
      authorizer: jwtAuthorizer,
    });

    // ============================================
    // EVENTBRIDGE SCHEDULE (Reaper every minute)
    // ============================================

    const rule = new events.Rule(this, 'ExpiryRule', {
      schedule: events.Schedule.expression('rate(1 minute)'),
    });

    rule.addTarget(new targets.LambdaFunction(reaperLambda));

    // ============================================
    // INPUTS
    // ============================================

    new CfnOutput(this, 'ApiUrl', {
      value: httpApi.apiEndpoint,
      description: 'API Gateway endpoint URL',
    });

    new CfnOutput(this, 'UserPoolId', {
      value: userPool.userPoolId,
      description: 'Cognito User Pool ID',
    });

    new CfnOutput(this, 'UserPoolClientId', {
      value: userPoolClient.userPoolClientId,
      description: 'Cognito User Pool Client ID',
    });

    // Table names for reference
    new CfnOutput(this, 'UsersTableName', {
      value: usersTable.tableName,
    });

    new CfnOutput(this, 'ClaimsTableName', {
      value: claimsTable.tableName,
    });

    new CfnOutput(this, 'InventoryLotsTableName', {
      value: inventoryLotsTable.tableName,
    });
  }
}