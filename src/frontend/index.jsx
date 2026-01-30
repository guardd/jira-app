import React, { useState, useEffect } from 'react';
import ForgeReconciler from '@forge/react';
import { Text, Box, Stack, Spinner, Button } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [assessment, setAssessment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchAssessment = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Resolver automatically fetches from storage when called without function key
      const response = await invoke('panel-resolver', {});

      // Handle response from storage
      if (response && response.success !== false) {
        if (response.overall_risk_level || response.issueKey) {
          setAssessment(response);
        } else {
          setError(response.message || response.error || 'No assessment data available');
        }
      } else {
        setError(response?.message || response?.error || 'Failed to fetch assessment');
      }
    } catch (err) {
      console.error('Error fetching assessment:', err);
      setError(err.message || 'An error occurred while fetching assessment');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessment();
  }, []);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      setError(null);
      
      // Call refresh-assessment function - pass functionKey directly in payload
      const response = await invoke('panel-resolver', {
        functionKey: 'refresh-assessment'
      });

      // Handle response
      if (response && response.success !== false) {
        if (response.overall_risk_level || response.issueKey) {
          setAssessment(response);
        } else {
          setError(response.message || response.error || 'Failed to run assessment');
        }
        } else {
          setError(response?.message || response?.error || 'Failed to run assessment');
        }
      } catch (err) {
        console.error('Error running assessment:', err);
        setError(err.message || 'An error occurred while running assessment');
    } finally {
      setRefreshing(false);
    }
  };

  const formatRiskLevel = (level) => {
    if (!level) return 'Unknown';
    return level.charAt(0).toUpperCase() + level.slice(1).toLowerCase();
  };

  const getRiskColor = (level) => {
    if (!level) return 'neutral';
    const normalized = level.toLowerCase();
    if (normalized === 'critical' || normalized === 'high') return 'danger';
    if (normalized === 'medium') return 'warning';
    if (normalized === 'low') return 'info';
    return 'success';
  };

  const formatScore = (score) => {
    if (score === null || score === undefined) return 'N/A';
    return (score * 100).toFixed(1) + '%';
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleString();
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <Box padding="space.400">
        <Stack gap="space.200" align="center">
          <Spinner />
          <Text>Loading risk assessment...</Text>
        </Stack>
      </Box>
    );
  }

  return (
    <Box padding="space.400">
      <Stack gap="space.300">
        {/* Header with Refresh Button */}
        <Stack gap="space.200" direction="row" spaceBetween>
          <Text size="medium" weight="bold">Orcho Risk Assessment</Text>
          <Button 
            appearance="default" 
            onClick={handleRefresh}
            isDisabled={refreshing}
          >
            {refreshing ? 'Running...' : 'Run Assessment'}
          </Button>
        </Stack>

        {/* Show error message or no assessment message */}
        {error && (
          <Box>
            <Text appearance="warning" size="small">{error}</Text>
          </Box>
        )}

        {!assessment && !error && (
          <Box>
            <Text>Click "Run Assessment" to generate a risk assessment.</Text>
          </Box>
        )}

        {/* Overall Risk Level */}
        {assessment?.overall_risk_level && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" appearance="subtle">Overall Risk Level</Text>
              <Text 
                size="large" 
                weight="bold"
                color={getRiskColor(assessment.overall_risk_level)}
              >
                {formatRiskLevel(assessment.overall_risk_level)}
              </Text>
            </Stack>
          </Box>
        )}

        {/* Risk Score */}
        {assessment?.overall_score !== undefined && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" appearance="subtle">Overall Score</Text>
              <Text size="medium">{formatScore(assessment.overall_score)}</Text>
            </Stack>
          </Box>
        )}


        {/* Detailed Scores */}
        {assessment?.scores && Object.keys(assessment.scores).length > 0 && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" weight="bold">Detailed Scores</Text>
              {Object.entries(assessment.scores).map(([key, value]) => (
                <Box key={key}>
                  <Stack gap="space.050" direction="row" spaceBetween>
                    <Text size="small">{key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</Text>
                    <Text size="small" weight="bold">{formatScore(value)}</Text>
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* Recommendations */}
        {assessment?.recommendations && assessment.recommendations.length > 0 && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" weight="bold">Recommendations</Text>
              {assessment.recommendations.map((rec, index) => (
                <Box key={index}>
                  <Text size="small">• {rec}</Text>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* Input Clarity Suggestions */}
        {assessment?.input_clarity_suggestions && assessment.input_clarity_suggestions.length > 0 && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" weight="bold">Input Clarity Suggestions</Text>
              {assessment.input_clarity_suggestions.map((suggestion, index) => (
                <Box key={index}>
                  <Text size="small">• {suggestion}</Text>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* Data Sensitivity Evidence */}
        {assessment?.data_sensitivity_evidence && assessment.data_sensitivity_evidence.length > 0 && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" weight="bold">Data Sensitivity Evidence</Text>
              {assessment.data_sensitivity_evidence.map((evidence, index) => (
                <Box key={index}>
                  <Text size="small">• {evidence}</Text>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* Blast Radius Affected Files */}
        {assessment?.blast_radius_affected_files && assessment.blast_radius_affected_files.length > 0 && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" weight="bold">Affected Files (Blast Radius)</Text>
              {assessment.blast_radius_affected_files.map((file, index) => (
                <Box key={index}>
                  <Text size="small">• {file}</Text>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* Blast Radius */}
        {assessment?.blast_radius !== undefined && (
          <Box>
            <Stack gap="space.100">
              <Text size="small" appearance="subtle">Blast Radius</Text>
              <Text size="small">{formatScore(assessment.blast_radius)}</Text>
            </Stack>
          </Box>
        )}

        {/* Timestamp */}
        {assessment && (assessment.timestamp || assessment.assessedAt) && (
          <Box>
            <Text size="xsmall" appearance="subtle">
              Assessed: {formatDate(assessment.timestamp || assessment.assessedAt)}
            </Text>
          </Box>
        )}

        {/* Issue Key */}
        {assessment?.issueKey && (
          <Box>
            <Text size="xsmall" appearance="subtle">
              Issue: {assessment.issueKey}
            </Text>
          </Box>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<App />);
