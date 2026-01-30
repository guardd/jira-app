# Orcho Jira Forge App

A Jira Forge app that automatically calls an external API when a ticket is created, parsing all ticket information. Includes a frontend panel displayed in Jira issues.

## Structure

- `manifest.yml` - Forge app configuration
- `src/index.js` - Backend handlers (issue creation handler, panel resolver)
- `src/frontend/index.jsx` - React component for issue panel UI
- `package.json` - Node.js dependencies

## Features

### Backend
- Automatically triggers when a Jira issue is created via `jira:issue_created` event
- Parses comprehensive ticket information including:
  - Basic issue details (key, summary, description)
  - Project and issue type information
  - Status, priority, and resolution
  - People (reporter, assignee, creator)
  - Dates (created, updated, due date, resolution date)
  - Labels, components, and versions
  - Issue links and relationships
  - Comments and attachments
  - Time tracking and worklog information
  - Custom fields
  - And more...

### Frontend
- Issue panel displayed in Jira tickets
- Shows integration status and information
- Refresh functionality

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Update the API endpoint in `manifest.yml` under `permissions.external.fetch.backend` (replace `https://api.example.com` with your actual API URL)

3. Deploy the app:
   ```bash
   npm run deploy
   ```

4. Install your app in an Atlassian site:
   ```bash
   npm run install
   ```

5. For local development, use tunnel:
   ```bash
   forge tunnel
   ```

## API Integration

The app is integrated with the **Orcho Risk Generation API** at `https://app.orcho.ai/risk`.

### How It Works

1. When a Jira issue is created, the app:
   - Parses all ticket information (summary, description, labels, comments, etc.)
   - Builds a comprehensive prompt from the ticket data
   - Calls the Orcho Risk Generation API (`/api/v1/generate-risk`)
   - Receives risk assessment (risk level, scores, recommendations)
   - Adds a comment to the Jira issue with the risk assessment results

### API Configuration

The API key is currently set to `test_key_orcho_12345` in `src/index.js`. To use a different API key:

1. Update the `ORCHO_API_KEY` constant in `src/index.js`
2. Or move it to Forge environment variables for better security

### API Endpoint

- **Base URL:** `https://app.orcho.ai/risk`
- **Endpoint:** `POST /api/v1/generate-risk`
- **Authentication:** `X-API-Key` header
- **Request:** `{ "prompt": "ticket information..." }`
- **Response:** Risk assessment with scores, risk level, and recommendations

### Risk Assessment Output

The API response includes:
- **Overall Risk Level:** critical, high, medium, low, or minimal
- **Overall Score:** 0.0 to 1.0
- **Individual Scores:** data_sensitivity, input_clarity, blast_radius, etc.
- **Recommendations:** Actionable recommendations based on risk factors

All of this information is automatically added as a comment to the Jira issue.

## Event Trigger Setup

The `handleIssueCreated` function is available to be called when issues are created. To set up automatic triggering:

### Option 1: Jira Automation Rules (Recommended)
1. Go to **Jira Settings** → **Automation**
2. Create a new rule
3. Set trigger: **Issue created**
4. Add action: **Send web request** or **Call Forge function**
5. Select the `issue-created-handler` function

### Option 2: Manual Call from UI
The function can be called manually from the issue panel or via other Forge functions.

## Frontend Panel

The issue panel appears in the right sidebar of Jira issues. It shows:
- Integration status
- Information about automatic API calls
- Refresh functionality

## Support

See [Get help](https://developer.atlassian.com/platform/forge/get-help/) for how to get help and provide feedback.
