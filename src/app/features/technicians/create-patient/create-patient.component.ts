import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';

@Component({
  selector: 'app-create-patient',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './create-patient.component.html',
  styleUrl: './create-patient.component.css'
})
export class CreatePatientComponent {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  saving  = false;
  error   = '';
  step: 'form' | 'success' = 'form';

  form = {
    name: '', email: '', processNumber: '',
    bloodGroup: '', rhFactor: '',
    sex: '', birthDate: '', phone: ''
  };

  createdCredentials: { email: string; password: string } | null = null;

  emailSending = false;
  emailSent    = false;
  emailError   = '';

  private generatePassword(): string {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let pwd = 'Tx';
    for (let i = 0; i < 7; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    return pwd;
  }

  submit(): void {
    const { name, email, processNumber, bloodGroup, rhFactor } = this.form;
    if (!name || !email || !processNumber || !bloodGroup || !rhFactor) {
      this.error = 'Preencha todos os campos obrigatórios.';
      return;
    }
    this.saving = true;
    this.error  = '';

    const password = this.generatePassword();
    const body = {
      name, email, password,
      phone:     this.form.phone     || undefined,
      sex:       this.form.sex       || undefined,
      birthDate: this.form.birthDate || undefined,
      active: true, type: 'patient',
      processNumber, bloodGroup, rhFactor
    };

    this.http.post<any>('/api/users/register', body)
      .pipe(catchError(err => {
        const msg = err.error?.error ?? err.error?.message ?? '';
        this.error  = msg.toLowerCase().includes('email already exists')
          ? 'Este email já está registado no sistema.'
          : msg || 'Erro ao criar paciente.';
        this.saving = false;
        this.cdr.detectChanges();
        return of(null);
      }))
      .subscribe(res => {
        this.saving = false;
        if (res) {
          this.createdCredentials = { email, password };
          this.step = 'success';
        }
        this.cdr.detectChanges();
      });
  }

  sendCredentialsByEmail(): void {
    if (!this.createdCredentials) return;
    this.emailSending = true;
    this.emailError   = '';

    this.http.post<any>('/api/email/send-credentials', {
      toEmail:  this.createdCredentials.email,
      toName:   this.form.name,
      password: this.createdCredentials.password,
    }).pipe(catchError(err => {
      this.emailSending = false;
      const serverMsg = err.error?.error ?? err.error?.message;
      this.emailError = serverMsg
        ? `Erro ao enviar email: ${serverMsg}`
        : (err.status === 0 ? 'Servidor não responde.' : `Erro ${err.status} ao enviar email.`);
      this.cdr.detectChanges();
      return of(null);
    })).subscribe(res => {
      this.emailSending = false;
      if (res) this.emailSent = true;
      this.cdr.detectChanges();
    });
  }

  reset(): void {
    this.form = { name: '', email: '', processNumber: '', bloodGroup: '', rhFactor: '', sex: '', birthDate: '', phone: '' };
    this.createdCredentials = null;
    this.error        = '';
    this.emailSent    = false;
    this.emailSending = false;
    this.emailError   = '';
    this.step  = 'form';
  }

  // ── XML Import ─────────────────────────────────────────────────────────────

  xmlImportLoading = false;
  xmlImportError   = '';

  importPatientXml(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file  = input.files?.[0];
    if (!file) return;
    input.value = '';

    const reader = new FileReader();
    reader.onload = (e) => {
      const xml = e.target?.result as string;
      this.xmlImportLoading = true;
      this.xmlImportError   = '';
      this.cdr.detectChanges();

      this.http.post<any>('/api/xml/patients/validate', { xml }).pipe(
        catchError(err => {
          const body = err.error;
          if (body?.validationErrors?.length) {
            this.xmlImportError = `Erros XSD: ${(body.validationErrors as string[]).join(' | ')}`;
          } else {
            this.xmlImportError = body?.error ?? `Erro ${err.status} ao validar XML.`;
          }
          this.xmlImportLoading = false;
          this.cdr.detectChanges();
          return of(null);
        })
      ).subscribe(res => {
        this.xmlImportLoading = false;
        if (!res) { this.cdr.detectChanges(); return; }
        const d = res.data;
        this.form.name          = d.name          ?? '';
        this.form.email         = d.email         ?? '';
        this.form.phone         = d.phone         ?? '';
        this.form.sex           = d.sex           ?? '';
        this.form.birthDate     = d.birthDate     ?? '';
        this.form.bloodGroup    = d.bloodGroup    ?? '';
        this.form.rhFactor      = d.rhFactor      ?? '';
        this.form.processNumber = d.processNumber ?? '';
        this.cdr.detectChanges();
      });
    };
    reader.readAsText(file);
  }
}
