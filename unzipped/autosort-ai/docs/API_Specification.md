openapi: 3.0.3
info:
  title: AutoSort AI API
  version: 1.0.0
  description: |
    AutoSort AI — automated car photo classification, sorting and renaming SaaS.
    All endpoints require `Authorization: Bearer {JWT}` unless noted.

servers:
  - url: https://your-backend.railway.app/api
    description: Production
  - url: http://localhost:3001/api
    description: Local development

security:
  - bearerAuth: []

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

  schemas:
    SlotDefinition:
      type: object
      required: [slot_id, position, label, sub_category, ai_prompt, threshold_pct, max_images, image_weight, text_weight]
      properties:
        slot_id:       { type: string, format: uuid }
        position:      { type: integer, minimum: 1 }
        label:         { type: string }
        sub_category:
          type: string
          enum: [Exterior, Interior, Engine, Wheels, Dashboard, Trunk, Documents, Other]
        ai_prompt:     { type: string }
        thumbnail_url: { type: string, nullable: true }
        threshold_pct: { type: number, minimum: 80, maximum: 99, default: 90 }
        max_images:    { type: integer, minimum: 1 }
        image_weight:  { type: integer, minimum: 0, maximum: 100 }
        text_weight:   { type: integer, minimum: 0, maximum: 100 }

    AssignedImage:
      type: object
      properties:
        photo_id:       { type: string, format: uuid }
        filename:       { type: string }
        thumb_url:      { type: string }
        confidence_pct: { type: number }
        is_enhanced:    { type: boolean }

    AssignedSlot:
      type: object
      properties:
        slot_index: { type: integer }
        slot_id:    { type: string, format: uuid }
        slot_name:  { type: string }
        images:
          type: array
          items: { $ref: '#/components/schemas/AssignedImage' }

    SidebarPhoto:
      type: object
      properties:
        photo_id:  { type: string, format: uuid }
        filename:  { type: string }
        thumb_url: { type: string }
        top_predictions:
          type: array
          items:
            type: object
            properties:
              slot_id:        { type: string, format: uuid }
              confidence_pct: { type: number }

    BatchMetrics:
      type: object
      properties:
        num_images:   { type: integer }
        num_assigned: { type: integer }
        num_sidebar:  { type: integer }

paths:

  /auth/register:
    post:
      tags: [Auth]
      security: []
      summary: Register a new garage account
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name, email]
              properties:
                name:        { type: string }
                email:       { type: string, format: email }
                ai_provider: { type: string, enum: [google, openai, anthropic] }
                api_key:     { type: string, description: "Encrypted at rest (AES-256)" }
      responses:
        '201':
          description: Garage created
          content:
            application/json:
              schema:
                type: object
                properties:
                  garage_id: { type: string, format: uuid }
                  token:     { type: string }

  /auth/login:
    post:
      tags: [Auth]
      security: []
      summary: Login to existing garage
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [email]
              properties:
                email: { type: string, format: email }
      responses:
        '200':
          description: JWT token
          content:
            application/json:
              schema:
                type: object
                properties:
                  garage_id: { type: string, format: uuid }
                  token:     { type: string }

  /jobs/upload:
    post:
      tags: [Jobs]
      summary: Upload batch of images for one car
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [files, template_id]
              properties:
                files:
                  type: array
                  items:
                    type: string
                    format: binary
                template_id:
                  type: string
                  format: uuid
                prefix:
                  type: string
                enhancement_mode:
                  type: string
                  enum: [Off, ExportOnly, Selective, All]
                  default: Selective
      responses:
        '201':
          description: Job created and queued
          content:
            application/json:
              schema:
                type: object
                properties:
                  job_id:     { type: string, format: uuid }
                  status:     { type: string, example: uploading }
                  totalFiles: { type: integer }

  /jobs/{job_id}/status:
    get:
      tags: [Jobs]
      summary: Poll job processing status
      parameters:
        - name: job_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        '200':
          description: Current job status
          content:
            application/json:
              schema:
                type: object
                properties:
                  job_id:     { type: string, format: uuid }
                  status:     { type: string, enum: [uploading, processing, done, failed] }
                  progress:   { type: integer, minimum: 0, maximum: 100 }
                  metrics:    { $ref: '#/components/schemas/BatchMetrics' }
                  created_at: { type: string, format: date-time }

  /jobs/{job_id}/result:
    get:
      tags: [Jobs]
      summary: Get full classification result
      parameters:
        - name: job_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        '200':
          description: Classified and sorted result
          content:
            application/json:
              schema:
                type: object
                properties:
                  job_id:
                    type: string
                    format: uuid
                  assigned_slots:
                    type: array
                    items: { $ref: '#/components/schemas/AssignedSlot' }
                  sidebar:
                    type: array
                    items: { $ref: '#/components/schemas/SidebarPhoto' }
                  manifest_url:
                    type: string

  /jobs/{job_id}/slot/{slot_id}/assign:
    post:
      tags: [Jobs]
      summary: Manually assign a photo to a slot
      parameters:
        - name: job_id
          in: path
          required: true
          schema: { type: string, format: uuid }
        - name: slot_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [photo_id]
              properties:
                photo_id:      { type: string, format: uuid }
                user_id:       { type: string, format: uuid }
                feedback_text: { type: string }
      responses:
        '200':
          description: Assignment updated
          content:
            application/json:
              schema:
                type: object
                properties:
                  success:            { type: boolean }
                  updated_assignment: { type: object }

  /jobs/{job_id}/export:
    post:
      tags: [Jobs]
      summary: Export assigned photos as ZIP
      parameters:
        - name: job_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                prefix:          { type: string, example: Tesla_Model_3 }
                rename_pattern:  { type: string, example: "{prefix}_{slotIndex:02d}.jpg" }
                include_enhanced: { type: boolean, default: true }
      responses:
        '200':
          description: Signed ZIP download URL
          content:
            application/json:
              schema:
                type: object
                properties:
                  zip_url:          { type: string }
                  manifest_url:     { type: string }
                  expires_in_seconds: { type: integer, example: 3600 }

  /templates:
    get:
      tags: [Templates]
      summary: List templates for a garage
      parameters:
        - name: garage_id
          in: query
          schema: { type: string, format: uuid }
      responses:
        '200':
          description: List of templates
          content:
            application/json:
              schema:
                type: array
                items:
                  type: object
                  properties:
                    id:         { type: string, format: uuid }
                    name:       { type: string }
                    slots:      { type: array, items: { $ref: '#/components/schemas/SlotDefinition' } }
                    is_active:  { type: boolean }
                    created_at: { type: string, format: date-time }

    post:
      tags: [Templates]
      summary: Create a new template
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name, slots]
              properties:
                name:  { type: string }
                slots:
                  type: array
                  items: { $ref: '#/components/schemas/SlotDefinition' }
      responses:
        '201':
          description: Template created
          content:
            application/json:
              schema:
                type: object
                properties:
                  template_id: { type: string, format: uuid }

  /analytics/template/{template_id}:
    get:
      tags: [Analytics]
      summary: Per-slot performance statistics
      parameters:
        - name: template_id
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        '200':
          description: Per-slot stats
          content:
            application/json:
              schema:
                type: object
                properties:
                  template_id: { type: string, format: uuid }
                  stats:
                    type: array
                    items:
                      type: object
                      properties:
                        slot_index:       { type: integer }
                        slot_label:       { type: string }
                        total_assignments: { type: integer }
                        auto_placed_pct:  { type: number }
                        avg_confidence:   { type: number }
                        overrides_count:  { type: integer }
                        avg_quality_score: { type: number }
