'use client'

import { useState, useCallback, useRef } from 'react'
import { callAIAgent, uploadFiles } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Progress } from '@/components/ui/progress'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  FaUpload,
  FaFileAlt,
  FaTimes,
  FaSearch,
  FaComments,
  FaChevronDown,
  FaChevronUp,
  FaPaperPlane,
  FaBuilding,
  FaMapMarkerAlt,
  FaDollarSign,
  FaCheckCircle,
  FaTimesCircle,
  FaBriefcase,
  FaSpinner
} from 'react-icons/fa'

// Agent configuration
const AGENT_ID = '6986f811a031e6710a7aba23'

// TypeScript interfaces based on expected agent response structure
interface JobMatch {
  id: string
  title: string
  company: string
  location: string
  salary_min: number
  salary_max: number
  match_score: number
  key_skill_matches: string[]
  description: string
  requirements: string[]
  match_analysis: string
  application_tips: string[]
  matched_skills: string[]
  missing_skills: string[]
  work_type: 'Remote' | 'Hybrid' | 'Onsite'
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: Date
}

interface Preferences {
  job_title: string
  location: string
  salary_min: number
  salary_max: number
  work_types: string[]
}

export default function Home() {
  // State management
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [resumeAssetId, setResumeAssetId] = useState<string | null>(null)
  const [uploadingResume, setUploadingResume] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const [preferences, setPreferences] = useState<Preferences>({
    job_title: '',
    location: '',
    salary_min: 50000,
    salary_max: 150000,
    work_types: ['Remote']
  })

  const [jobMatches, setJobMatches] = useState<JobMatch[]>([])
  const [findingMatches, setFindingMatches] = useState(false)
  const [matchError, setMatchError] = useState<string | null>(null)
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null)

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [sendingMessage, setSendingMessage] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const chatScrollRef = useRef<HTMLDivElement>(null)

  // File upload handlers
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file type
    const validTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    if (!validTypes.includes(file.type)) {
      setUploadError('Please upload a PDF or DOCX file')
      return
    }

    setResumeFile(file)
    setUploadError(null)

    // Upload file immediately
    await uploadResume(file)
  }

  const uploadResume = async (file: File) => {
    setUploadingResume(true)
    setUploadError(null)

    try {
      const result = await uploadFiles(file)

      if (result.success && result.asset_ids.length > 0) {
        setResumeAssetId(result.asset_ids[0])
      } else {
        setUploadError(result.error || 'Failed to upload resume')
        setResumeFile(null)
      }
    } catch (error) {
      setUploadError('Network error during upload')
      setResumeFile(null)
    } finally {
      setUploadingResume(false)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const file = e.dataTransfer.files[0]
    if (!file) return

    const validTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    if (!validTypes.includes(file.type)) {
      setUploadError('Please upload a PDF or DOCX file')
      return
    }

    setResumeFile(file)
    setUploadError(null)
    await uploadResume(file)
  }

  const clearResume = () => {
    setResumeFile(null)
    setResumeAssetId(null)
    setUploadError(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // Find matches handler
  const handleFindMatches = async () => {
    if (!resumeAssetId) {
      setMatchError('Please upload your resume first')
      return
    }

    if (!preferences.job_title) {
      setMatchError('Please enter a job title')
      return
    }

    setFindingMatches(true)
    setMatchError(null)
    setJobMatches([])

    try {
      const message = `Find job matches for the uploaded resume. Preferences: Job Title: ${preferences.job_title}, Location: ${preferences.location || 'Any'}, Salary Range: $${preferences.salary_min.toLocaleString()} - $${preferences.salary_max.toLocaleString()}, Work Types: ${preferences.work_types.join(', ')}`

      const result = await callAIAgent(message, AGENT_ID, {
        assets: [resumeAssetId]
      })

      if (result.success && result.response.status === 'success') {
        // Parse job matches from response
        const parsedMatches = parseJobMatches(result.response.result)
        setJobMatches(parsedMatches)

        if (parsedMatches.length === 0) {
          setMatchError('No job matches found. Try adjusting your preferences.')
        }
      } else {
        setMatchError(result.response.message || 'Failed to find job matches')
      }
    } catch (error) {
      setMatchError('Network error while finding matches')
    } finally {
      setFindingMatches(false)
    }
  }

  // Parse job matches from agent response
  const parseJobMatches = (result: any): JobMatch[] => {
    try {
      // Handle different possible response structures
      let matchesData = result

      if (result.matches) matchesData = result.matches
      if (result.jobs) matchesData = result.jobs
      if (result.job_matches) matchesData = result.job_matches

      if (!Array.isArray(matchesData)) {
        // Try to extract from text response
        if (result.text && typeof result.text === 'string') {
          // Agent might return structured data in text
          const jsonMatch = result.text.match(/\[[\s\S]*\]/)
          if (jsonMatch) {
            matchesData = JSON.parse(jsonMatch[0])
          }
        }
      }

      if (!Array.isArray(matchesData)) {
        return []
      }

      // Map to JobMatch interface
      return matchesData.map((job: any, index: number) => ({
        id: job.id || `job-${index}`,
        title: job.title || job.job_title || 'Unknown Position',
        company: job.company || job.company_name || 'Unknown Company',
        location: job.location || job.job_location || 'Not specified',
        salary_min: job.salary_min || job.min_salary || 0,
        salary_max: job.salary_max || job.max_salary || 0,
        match_score: job.match_score || job.score || 0,
        key_skill_matches: job.key_skill_matches || job.matched_skills || [],
        description: job.description || job.job_description || '',
        requirements: job.requirements || [],
        match_analysis: job.match_analysis || job.analysis || '',
        application_tips: job.application_tips || job.tips || [],
        matched_skills: job.matched_skills || job.key_skill_matches || [],
        missing_skills: job.missing_skills || job.skill_gaps || [],
        work_type: job.work_type || 'Onsite'
      })).sort((a, b) => b.match_score - a.match_score)
    } catch (error) {
      console.error('Error parsing job matches:', error)
      return []
    }
  }

  // Chat handlers
  const handleSendMessage = async () => {
    if (!chatInput.trim() || sendingMessage) return

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: chatInput.trim(),
      timestamp: new Date()
    }

    setChatMessages(prev => [...prev, userMessage])
    setChatInput('')
    setSendingMessage(true)

    try {
      const contextMessage = jobMatches.length > 0
        ? `Context: User has ${jobMatches.length} job matches. Question: ${userMessage.content}`
        : userMessage.content

      const result = await callAIAgent(contextMessage, AGENT_ID, {
        assets: resumeAssetId ? [resumeAssetId] : undefined
      })

      let agentContent = 'I apologize, but I encountered an error processing your question.'

      if (result.success && result.response.status === 'success') {
        // Extract text from response
        agentContent = result.response.result.text
          || result.response.result.message
          || result.response.result.answer
          || result.response.message
          || 'I received your question but couldn\'t generate a response.'
      }

      const agentMessage: ChatMessage = {
        id: `msg-${Date.now()}-agent`,
        role: 'agent',
        content: agentContent,
        timestamp: new Date()
      }

      setChatMessages(prev => [...prev, agentMessage])

      // Scroll to bottom
      setTimeout(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight
        }
      }, 100)
    } catch (error) {
      const errorMessage: ChatMessage = {
        id: `msg-${Date.now()}-error`,
        role: 'agent',
        content: 'Network error. Please try again.',
        timestamp: new Date()
      }
      setChatMessages(prev => [...prev, errorMessage])
    } finally {
      setSendingMessage(false)
    }
  }

  // Get match score color
  const getMatchScoreColor = (score: number) => {
    if (score >= 90) return 'text-green-600 bg-green-50 border-green-200'
    if (score >= 70) return 'text-yellow-600 bg-yellow-50 border-yellow-200'
    return 'text-orange-600 bg-orange-50 border-orange-200'
  }

  const getMatchScoreBadgeColor = (score: number) => {
    if (score >= 90) return 'bg-green-600'
    if (score >= 70) return 'bg-yellow-600'
    return 'bg-orange-600'
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FaBriefcase className="text-blue-600 text-2xl" />
              <h1 className="text-2xl font-bold text-gray-900">JobMatch AI</h1>
            </div>
            <p className="text-sm text-gray-500">AI-Powered Job Matching</p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Input Panel - Left 40% */}
          <div className="lg:col-span-2 space-y-6">
            {/* Resume Upload Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FaFileAlt className="text-blue-600" />
                  Upload Resume
                </CardTitle>
                <CardDescription>Upload your resume in PDF or DOCX format</CardDescription>
              </CardHeader>
              <CardContent>
                <div
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
                    resumeFile ? 'border-green-400 bg-green-50' : 'border-gray-300 hover:border-blue-400 hover:bg-blue-50'
                  }`}
                  onClick={() => !resumeFile && fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  {uploadingResume ? (
                    <div className="flex flex-col items-center gap-2">
                      <FaSpinner className="text-blue-600 text-3xl animate-spin" />
                      <p className="text-sm text-gray-600">Uploading...</p>
                    </div>
                  ) : resumeFile ? (
                    <div className="flex flex-col items-center gap-2">
                      <FaCheckCircle className="text-green-600 text-3xl" />
                      <p className="text-sm font-medium text-gray-900">{resumeFile.name}</p>
                      <p className="text-xs text-gray-500">{(resumeFile.size / 1024).toFixed(1)} KB</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          clearResume()
                        }}
                        className="mt-2"
                      >
                        <FaTimes className="mr-2" />
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <FaUpload className="text-gray-400 text-3xl" />
                      <p className="text-sm text-gray-600">Drag & drop or click to upload</p>
                      <p className="text-xs text-gray-400">PDF or DOCX, max 10MB</p>
                    </div>
                  )}
                </div>

                {uploadError && (
                  <Alert className="mt-4 border-red-200 bg-red-50">
                    <FaTimesCircle className="text-red-600" />
                    <AlertDescription className="text-red-800">{uploadError}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* Preferences Form */}
            <Card>
              <CardHeader>
                <CardTitle>Job Preferences</CardTitle>
                <CardDescription>Specify your ideal job criteria</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Job Title */}
                <div className="space-y-2">
                  <Label htmlFor="job-title">Job Title</Label>
                  <Input
                    id="job-title"
                    placeholder="e.g., Software Engineer, Product Manager"
                    value={preferences.job_title}
                    onChange={(e) => setPreferences(prev => ({ ...prev, job_title: e.target.value }))}
                  />
                </div>

                {/* Location */}
                <div className="space-y-2">
                  <Label htmlFor="location">Preferred Location</Label>
                  <Input
                    id="location"
                    placeholder="e.g., San Francisco, New York, Remote"
                    value={preferences.location}
                    onChange={(e) => setPreferences(prev => ({ ...prev, location: e.target.value }))}
                  />
                </div>

                {/* Salary Range */}
                <div className="space-y-3">
                  <Label>Salary Range (Annual)</Label>
                  <div className="flex items-center gap-4 text-sm text-gray-700">
                    <span>${preferences.salary_min.toLocaleString()}</span>
                    <span>-</span>
                    <span>${preferences.salary_max.toLocaleString()}</span>
                  </div>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-xs text-gray-500">Minimum</Label>
                      <Slider
                        value={[preferences.salary_min]}
                        onValueChange={(value) => setPreferences(prev => ({
                          ...prev,
                          salary_min: Math.min(value[0], prev.salary_max - 10000)
                        }))}
                        min={30000}
                        max={300000}
                        step={5000}
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-gray-500">Maximum</Label>
                      <Slider
                        value={[preferences.salary_max]}
                        onValueChange={(value) => setPreferences(prev => ({
                          ...prev,
                          salary_max: Math.max(value[0], prev.salary_min + 10000)
                        }))}
                        min={30000}
                        max={300000}
                        step={5000}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>

                {/* Work Type */}
                <div className="space-y-2">
                  <Label>Work Type</Label>
                  <ToggleGroup
                    type="multiple"
                    value={preferences.work_types}
                    onValueChange={(value) => {
                      if (value.length > 0) {
                        setPreferences(prev => ({ ...prev, work_types: value }))
                      }
                    }}
                    className="justify-start"
                  >
                    <ToggleGroupItem value="Remote" aria-label="Remote">
                      Remote
                    </ToggleGroupItem>
                    <ToggleGroupItem value="Hybrid" aria-label="Hybrid">
                      Hybrid
                    </ToggleGroupItem>
                    <ToggleGroupItem value="Onsite" aria-label="Onsite">
                      Onsite
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>

                {/* Find Matches Button */}
                <Button
                  onClick={handleFindMatches}
                  disabled={!resumeAssetId || !preferences.job_title || findingMatches}
                  className="w-full bg-blue-600 hover:bg-blue-700"
                  size="lg"
                >
                  {findingMatches ? (
                    <>
                      <FaSpinner className="mr-2 animate-spin" />
                      Finding Matches...
                    </>
                  ) : (
                    <>
                      <FaSearch className="mr-2" />
                      Find Matches
                    </>
                  )}
                </Button>

                {matchError && (
                  <Alert className="border-red-200 bg-red-50">
                    <FaTimesCircle className="text-red-600" />
                    <AlertDescription className="text-red-800">{matchError}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Results Panel - Right 60% */}
          <div className="lg:col-span-3">
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>Job Matches</span>
                  {jobMatches.length > 0 && (
                    <Badge variant="secondary">{jobMatches.length} matches</Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  {jobMatches.length > 0
                    ? 'Click on a job to view details and match analysis'
                    : 'Upload your resume and set preferences to find matching jobs'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[calc(100vh-280px)]">
                  {jobMatches.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <FaBriefcase className="text-gray-300 text-6xl mb-4" />
                      <h3 className="text-lg font-medium text-gray-900 mb-2">No job matches yet</h3>
                      <p className="text-sm text-gray-500 max-w-sm">
                        Upload your resume and fill in your preferences, then click "Find Matches" to discover opportunities tailored to your profile.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {jobMatches.map((job) => (
                        <Card
                          key={job.id}
                          className={`cursor-pointer transition-all hover:shadow-md ${
                            expandedJobId === job.id ? 'ring-2 ring-blue-500' : ''
                          }`}
                        >
                          <CardContent className="p-4">
                            {/* Job Header */}
                            <div
                              onClick={() => setExpandedJobId(expandedJobId === job.id ? null : job.id)}
                              className="flex items-start justify-between gap-4"
                            >
                              <div className="flex-1">
                                <div className="flex items-start gap-3">
                                  <div className="w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                                    <FaBuilding className="text-gray-400 text-xl" />
                                  </div>
                                  <div className="flex-1">
                                    <h3 className="font-semibold text-lg text-gray-900 mb-1">{job.title}</h3>
                                    <p className="text-sm text-gray-600 mb-2">{job.company}</p>
                                    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500">
                                      <span className="flex items-center gap-1">
                                        <FaMapMarkerAlt className="text-gray-400" />
                                        {job.location}
                                      </span>
                                      {job.salary_min > 0 && job.salary_max > 0 && (
                                        <span className="flex items-center gap-1">
                                          <FaDollarSign className="text-gray-400" />
                                          ${job.salary_min.toLocaleString()} - ${job.salary_max.toLocaleString()}
                                        </span>
                                      )}
                                      <Badge variant="outline" className="text-xs">
                                        {job.work_type}
                                      </Badge>
                                    </div>
                                  </div>
                                </div>

                                {/* Match Score Badge */}
                                <div className="mt-4 flex items-center gap-2">
                                  <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border ${getMatchScoreColor(job.match_score)}`}>
                                    <div className="relative w-8 h-8">
                                      <svg className="w-8 h-8 transform -rotate-90">
                                        <circle
                                          cx="16"
                                          cy="16"
                                          r="14"
                                          stroke="currentColor"
                                          strokeWidth="3"
                                          fill="none"
                                          className="opacity-20"
                                        />
                                        <circle
                                          cx="16"
                                          cy="16"
                                          r="14"
                                          stroke="currentColor"
                                          strokeWidth="3"
                                          fill="none"
                                          strokeDasharray={`${2 * Math.PI * 14}`}
                                          strokeDashoffset={`${2 * Math.PI * 14 * (1 - job.match_score / 100)}`}
                                          className="transition-all"
                                        />
                                      </svg>
                                      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">
                                        {job.match_score}
                                      </span>
                                    </div>
                                    <span className="text-sm font-medium">Match</span>
                                  </div>

                                  {expandedJobId === job.id ? (
                                    <FaChevronUp className="text-gray-400 ml-auto" />
                                  ) : (
                                    <FaChevronDown className="text-gray-400 ml-auto" />
                                  )}
                                </div>

                                {/* Key Skills */}
                                {job.key_skill_matches.length > 0 && (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    {job.key_skill_matches.slice(0, 5).map((skill, idx) => (
                                      <Badge key={idx} variant="secondary" className="text-xs">
                                        {skill}
                                      </Badge>
                                    ))}
                                    {job.key_skill_matches.length > 5 && (
                                      <Badge variant="secondary" className="text-xs">
                                        +{job.key_skill_matches.length - 5} more
                                      </Badge>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Expanded Details */}
                            {expandedJobId === job.id && (
                              <div className="mt-6 pt-6 border-t space-y-6">
                                {/* Job Description */}
                                {job.description && (
                                  <div>
                                    <h4 className="font-semibold text-gray-900 mb-2">Job Description</h4>
                                    <p className="text-sm text-gray-600 whitespace-pre-line">{job.description}</p>
                                  </div>
                                )}

                                {/* Requirements */}
                                {job.requirements.length > 0 && (
                                  <div>
                                    <h4 className="font-semibold text-gray-900 mb-2">Requirements</h4>
                                    <ul className="space-y-1">
                                      {job.requirements.map((req, idx) => (
                                        <li key={idx} className="text-sm text-gray-600 flex items-start gap-2">
                                          <span className="text-blue-600 mt-1">•</span>
                                          <span>{req}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {/* Match Analysis */}
                                {job.match_analysis && (
                                  <div>
                                    <h4 className="font-semibold text-gray-900 mb-2">Match Analysis</h4>
                                    <p className="text-sm text-gray-600 whitespace-pre-line">{job.match_analysis}</p>
                                  </div>
                                )}

                                {/* Skill Gap Analysis */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {/* Matched Skills */}
                                  {job.matched_skills.length > 0 && (
                                    <div>
                                      <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                        <FaCheckCircle className="text-green-600" />
                                        Matched Skills
                                      </h4>
                                      <div className="flex flex-wrap gap-2">
                                        {job.matched_skills.map((skill, idx) => (
                                          <Badge key={idx} className="bg-green-100 text-green-800 border-green-200">
                                            {skill}
                                          </Badge>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Missing Skills */}
                                  {job.missing_skills.length > 0 && (
                                    <div>
                                      <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                        <FaTimesCircle className="text-orange-600" />
                                        Skills to Develop
                                      </h4>
                                      <div className="flex flex-wrap gap-2">
                                        {job.missing_skills.map((skill, idx) => (
                                          <Badge key={idx} variant="outline" className="text-orange-800 border-orange-200">
                                            {skill}
                                          </Badge>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Application Tips */}
                                {job.application_tips.length > 0 && (
                                  <div>
                                    <h4 className="font-semibold text-gray-900 mb-2">Application Tips</h4>
                                    <ul className="space-y-1">
                                      {job.application_tips.map((tip, idx) => (
                                        <li key={idx} className="text-sm text-gray-600 flex items-start gap-2">
                                          <FaCheckCircle className="text-blue-600 mt-1 flex-shrink-0" />
                                          <span>{tip}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Chat Drawer */}
      <div className={`fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg transition-all duration-300 ${
        chatOpen ? 'h-96' : 'h-14'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Chat Header */}
          <button
            onClick={() => setChatOpen(!chatOpen)}
            className="w-full flex items-center justify-between py-4 hover:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <FaComments className="text-blue-600 text-xl" />
              <span className="font-semibold text-gray-900">Ask Questions</span>
              {chatMessages.length > 0 && (
                <Badge variant="secondary" className="ml-2">{chatMessages.length}</Badge>
              )}
            </div>
            {chatOpen ? (
              <FaChevronDown className="text-gray-400" />
            ) : (
              <FaChevronUp className="text-gray-400" />
            )}
          </button>

          {/* Chat Content */}
          {chatOpen && (
            <div className="pb-4">
              {/* Messages */}
              <ScrollArea className="h-64 mb-4 border rounded-lg" ref={chatScrollRef}>
                <div className="p-4 space-y-4">
                  {chatMessages.length === 0 ? (
                    <div className="text-center py-8">
                      <FaComments className="text-gray-300 text-4xl mx-auto mb-2" />
                      <p className="text-sm text-gray-500">Ask questions about the job matches or your application</p>
                    </div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-lg px-4 py-2 ${
                            msg.role === 'user'
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 text-gray-900'
                          }`}
                        >
                          <p className="text-sm whitespace-pre-line">{msg.content}</p>
                          <p className={`text-xs mt-1 ${
                            msg.role === 'user' ? 'text-blue-100' : 'text-gray-500'
                          }`}>
                            {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>

              {/* Input */}
              <div className="flex gap-2">
                <Input
                  placeholder="Ask about job matches, application tips, or skill gaps..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                  disabled={sendingMessage}
                  className="flex-1"
                />
                <Button
                  onClick={handleSendMessage}
                  disabled={!chatInput.trim() || sendingMessage}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {sendingMessage ? (
                    <FaSpinner className="animate-spin" />
                  ) : (
                    <FaPaperPlane />
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
