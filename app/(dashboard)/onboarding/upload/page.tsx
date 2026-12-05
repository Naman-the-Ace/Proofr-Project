'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Upload, FileText, CheckCircle, AlertCircle, Loader2, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { validatePDFFile, fileToBuffer, extractTextFromPDF } from '@/lib/pdf'
import { useOnboardingStore } from '@/lib/onboarding'

export default function UploadPage() {
  const router = useRouter()
  const { setResumeText, markStepComplete, setStep } = useOnboardingStore()
  const [file, setFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [dragActive, setDragActive] = useState(false)

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0])
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0])
    }
  }

  const handleFile = (selectedFile: File) => {
    const validation = validatePDFFile(selectedFile)
    if (!validation.valid) {
      toast({ title: 'Invalid file', description: validation.error, variant: 'destructive' })
      return
    }
    setFile(selectedFile)
  }

  const handleUpload = async () => {
    if (!file) return

    setIsUploading(true)
    try {
      const buffer = await fileToBuffer(file)
      const text = await extractTextFromPDF(buffer)

      // Store resume text in onboarding store
      setResumeText(text)

      const formData = new FormData()
      formData.append('file', file)
      formData.append('text', text)

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Upload failed')
      }

      const data = await response.json()
      toast({ title: 'Success', description: 'Resume uploaded successfully' })
      
      // Mark step 1 complete and advance to step 2
      markStepComplete(1)
      setStep(2)
      router.push('/dashboard/onboarding/extract')
    } catch (error: any) {
      toast({ title: 'Upload failed', description: error.message, variant: 'destructive' })
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Upload Your Resume</h1>
        <p className="text-muted-foreground mt-2">Upload a PDF resume. We'll extract your education, experience, skills, and more.</p>
      </div>

      <Card className={cn('transition-all', dragActive && 'ring-2 ring-primary')}>
        <CardHeader>
          <CardTitle>Drop your PDF here or click to browse</CardTitle>
          <CardDescription>Max 5MB. Text-based PDFs work best.</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            className={cn(
              'border-2 border-dashed rounded-lg p-8 text-center transition-colors',
              dragActive ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50'
            )}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept=".pdf"
              onChange={handleFileChange}
              className="hidden"
              id="resume-upload"
              disabled={isUploading}
            />
            <label htmlFor="resume-upload" className="cursor-pointer">
              <Upload className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
              <p className="text-lg font-medium mb-2">Drag & drop your resume</p>
              <p className="text-sm text-muted-foreground">or click to browse</p>
              {file && (
                <div className="mt-4 flex items-center justify-center gap-2 text-green-600">
                  <CheckCircle className="h-5 w-5" />
                  <span>{file.name} ({(file.size / 1024).toFixed(1)} KB)</span>
                </div>
              )}
            </label>
          </div>

          {file && (
            <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-center gap-2 text-green-800">
                <CheckCircle className="h-5 w-5" />
                <span className="font-medium">Ready to upload</span>
              </div>
              <p className="text-sm text-green-700 mt-1">{file.name}</p>
            </div>
          )}

          <Button
            onClick={handleUpload}
            disabled={isUploading || !file}
            className="w-full mt-6"
            size="lg"
          >
            {isUploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Extracting facts...
              </>
            ) : (
              'Upload & Extract Facts'
            )}
          </Button>
        </CardContent>
      </Card>

      <div className="mt-6 p-4 bg-muted/50 rounded-lg">
        <h3 className="font-medium mb-2">Tips for best results:</h3>
        <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
          <li>Use a text-based PDF (not scanned/image)</li>
          <li>Include clear sections: Education, Experience, Skills, Projects</li>
          <li>Standard fonts work better than stylized ones</li>
          <li>Keep it under 2 pages for faster processing</li>
        </ul>
      </div>
    </div>
  )
}