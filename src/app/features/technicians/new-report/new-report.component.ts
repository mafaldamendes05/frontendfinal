import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-new-report',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './new-report.component.html',
  styleUrl: './new-report.component.css'
})
export class NewReportComponent implements OnInit {
  private http   = inject(HttpClient);
  private cdr    = inject(ChangeDetectorRef);
  private router = inject(Router);
  private auth   = inject(AuthService);

  patients: any[] = [];
  organs: any[] = [];
  technicianId = '';
  loading = true;
  submitting = false;
  submitError = '';
  submitSuccess = false;

  editMode = false;
  editId   = '';

  patientSearch      = '';
  showPatientDropdown = false;

  get filteredPatients(): any[] {
    const q = this.patientSearch.toLowerCase().trim();
    if (!q) return this.patients;
    return this.patients.filter(p => {
      const name   = (typeof p.user === 'object' ? p.user?.name : '') ?? '';
      const proc   = String(p.processNumber ?? '');
      const blood  = `${p.bloodGroup ?? ''}${this.rhLabel(p.rhFactor)}`;
      return name.toLowerCase().includes(q) || proc.includes(q) || blood.toLowerCase().includes(q);
    });
  }

  selectPatient(p: any): void {
    this.form.patient     = p._id;
    this.patientSearch    = this.patientDisplayName(p);
    this.showPatientDropdown = false;
  }

  patientDisplayName(p: any): string {
    const name = typeof p.user === 'object' ? (p.user?.name ?? '') : '';
    return `${name} — Proc. ${p.processNumber} (${p.bloodGroup}${this.rhLabel(p.rhFactor)})`;
  }

  clearPatient(): void {
    this.form.patient  = '';
    this.patientSearch = '';
    this.showPatientDropdown = true;
  }

  hideDropdownDelayed(): void {
    setTimeout(() => { this.showPatientDropdown = false; }, 150);
  }

  form: any = {
    patient: '', reportType: 'donor', clinicalStatus: 'stable', organ: '', notes: '',
    bloodPressureSystolic: '', bloodPressureDiastolic: '',
    heartRate: '', respiratoryRate: '', temperature: '', weight: '', height: '',
    hla: '',
    creatinine: '', glomerularFiltrationRate: '', hemoglobin: '', platelets: '', leucocytes: '',
    sodium: '', potassium: '', alt: '', ast: '', bilirubin: '',
    hiv: false, hepatitisB: false, hepatitisC: false,
    cmv: false, ebv: false, toxoplasmosis: false
  };

  ngOnInit(): void {
    const user = this.auth.user();

    // Verificar se é modo edição (dados guardados em localStorage pelo componente de relatórios)
    const editJson = localStorage.getItem('transplant.editReport');
    if (editJson) {
      localStorage.removeItem('transplant.editReport');
      try {
        const editReport = JSON.parse(editJson);
        this.editMode = true;
        this.editId   = editReport._id ?? '';
        this.prefillForm(editReport);
      } catch { /* JSON inválido, ignorar */ }
    }

    forkJoin({
      patients: this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      users:    this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      organs:   this.http.get<any[]>('/api/organs').pipe(timeout(8000), catchError(() => of([])))
    }).subscribe({
      next: ({ patients, users, organs }) => {
        this.organs = organs;
        this.patients = patients.length
          ? patients
          : users.filter((u: any) => u.type === 'patient').map((u: any) => ({
              _id: u._id, processNumber: u.processNumber ?? '—',
              bloodGroup: u.bloodGroup ?? '—', rhFactor: u.rhFactor ?? '—', user: u
            }));
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });

    this.http.get<any[]>('/api/technicians').pipe(
      timeout(5000),
      catchError(() => of([]))
    ).subscribe(technicians => {
      const tech = technicians.find((t: any) =>
        (typeof t.user === 'string' ? t.user : t.user?._id) === user?.id
      );
      this.technicianId = tech?._id ?? (user?.id ?? '');
      this.cdr.detectChanges();
    });
  }

  private prefillForm(r: any): void {
    this.form.patient = typeof r.patient === 'string' ? r.patient : (r.patient?._id ?? '');
    // preenche o campo de pesquisa com o nome do paciente em modo edição
    if (r.patient && typeof r.patient === 'object') {
      this.patientSearch = this.patientDisplayName(r.patient);
    }
    this.form.reportType    = r.reportType    ?? 'donor';
    this.form.clinicalStatus = r.clinicalStatus ?? 'stable';
    this.form.organ         = typeof r.organ === 'string' ? r.organ : (r.organ?._id ?? '');
    this.form.notes         = r.notes ?? '';

    const vs = r.vitalSigns ?? {};
    if (vs.bloodPressure?.includes('/')) {
      const [sys, dia] = vs.bloodPressure.split('/');
      this.form.bloodPressureSystolic  = sys ?? '';
      this.form.bloodPressureDiastolic = dia ?? '';
    }
    this.form.heartRate       = vs.heartRate       ?? '';
    this.form.respiratoryRate = vs.respiratoryRate ?? '';
    this.form.temperature     = vs.temperature     ?? '';
    this.form.weight          = vs.weight          ?? '';
    this.form.height          = vs.height          ?? '';

    this.form.hla = r.hla ?? '';

    const lab = r.labValues ?? {};
    this.form.creatinine               = lab.creatinine               ?? '';
    this.form.glomerularFiltrationRate = lab.glomerularFiltrationRate ?? '';
    this.form.hemoglobin = lab.hemoglobin ?? '';
    this.form.platelets  = lab.platelets  ?? '';
    this.form.leucocytes = lab.leucocytes ?? '';
    this.form.sodium     = lab.sodium     ?? '';
    this.form.potassium  = lab.potassium  ?? '';
    this.form.alt        = lab.alt        ?? '';
    this.form.ast        = lab.ast        ?? '';
    this.form.bilirubin  = lab.bilirubin  ?? '';

    const sero = r.serology ?? {};
    this.form.hiv           = sero.hiv           ?? false;
    this.form.hepatitisB    = sero.hepatitisB    ?? false;
    this.form.hepatitisC    = sero.hepatitisC    ?? false;
    this.form.cmv           = sero.cmv           ?? false;
    this.form.ebv           = sero.ebv           ?? false;
    this.form.toxoplasmosis = sero.toxoplasmosis ?? false;
  }

  getPatientName(p: any): string {
    return typeof p.user === 'object' ? (p.user?.name ?? 'Paciente') : 'Paciente';
  }

  rhLabel(rh: string): string {
    return rh === 'positive' ? '+' : rh === 'negative' ? '−' : '';
  }

  submit(): void {
    if (!this.technicianId) {
      this.submitError = 'Perfil de técnico não encontrado. Registe-se novamente ou contacte o administrador.';
      return;
    }
    if (!this.form.patient) { this.submitError = 'Selecione um paciente.'; return; }

    this.submitting  = true;
    this.submitError = '';

    const payload: any = {
      technician:       this.technicianId,
      patient:          this.form.patient,
      reportType:       this.form.reportType,
      clinicalStatus:   this.form.clinicalStatus,
      validationStatus: 'pending',
      notes:            this.form.notes,
      vitalSigns: {
        bloodPressure: this.form.bloodPressureSystolic && this.form.bloodPressureDiastolic
          ? `${this.form.bloodPressureSystolic}/${this.form.bloodPressureDiastolic}` : '',
        heartRate:       this.form.heartRate       ? Number(this.form.heartRate)       : undefined,
        respiratoryRate: this.form.respiratoryRate ? Number(this.form.respiratoryRate) : undefined,
        temperature:     this.form.temperature     ? Number(this.form.temperature)     : undefined,
        weight:          this.form.weight          ? Number(this.form.weight)          : undefined,
        height:          this.form.height          ? Number(this.form.height)          : undefined
      },
      hla: this.form.hla || undefined,
      labValues: {
        creatinine:               this.form.creatinine               ? Number(this.form.creatinine)               : undefined,
        glomerularFiltrationRate: this.form.glomerularFiltrationRate ? Number(this.form.glomerularFiltrationRate) : undefined,
        hemoglobin: this.form.hemoglobin ? Number(this.form.hemoglobin) : undefined,
        platelets:  this.form.platelets  ? Number(this.form.platelets)  : undefined,
        leucocytes: this.form.leucocytes ? Number(this.form.leucocytes) : undefined,
        sodium:     this.form.sodium     ? Number(this.form.sodium)     : undefined,
        potassium:  this.form.potassium  ? Number(this.form.potassium)  : undefined,
        alt:        this.form.alt        ? Number(this.form.alt)        : undefined,
        ast:        this.form.ast        ? Number(this.form.ast)        : undefined,
        bilirubin:  this.form.bilirubin  ? Number(this.form.bilirubin)  : undefined
      },
      serology: {
        hiv: this.form.hiv, hepatitisB: this.form.hepatitisB,
        hepatitisC: this.form.hepatitisC, cmv: this.form.cmv,
        ebv: this.form.ebv, toxoplasmosis: this.form.toxoplasmosis
      }
    };

    if (this.form.organ) payload.organ = this.form.organ;

    const req = this.editMode && this.editId
      ? this.http.put(`/api/reports/${this.editId}`, payload)
      : this.http.post('/api/reports', payload);

    req.subscribe({
      next: () => {
        this.submitting    = false;
        this.submitSuccess = true;
        this.cdr.detectChanges();
        setTimeout(() => this.router.navigate(['/reports']), 1500);
      },
      error: (err: any) => {
        this.submitting  = false;
        this.submitError = err?.error?.error ?? err?.error?.message ?? 'Erro ao guardar relatório.';
        this.cdr.detectChanges();
      }
    });
  }

  cancel(): void {
    this.router.navigate(['/reports']);
  }

  // ── XML Import ─────────────────────────────────────────────────────────────

  xmlImportLoading = false;
  xmlImportError   = '';
  xmlImportSuccess = false;

  importReportXml(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file  = input.files?.[0];
    if (!file) return;
    input.value = '';

    const reader = new FileReader();
    reader.onload = (e) => {
      const xml = e.target?.result as string;
      this.xmlImportLoading = true;
      this.xmlImportError   = '';
      this.xmlImportSuccess = false;
      this.cdr.detectChanges();

      this.http.post<any>('/api/xml/reports/validate', { xml }).pipe(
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

        const d  = res.data;
        const vs = d.vitalSigns  ?? {};
        const lb = d.labValues   ?? {};
        const se = d.serology    ?? {};

        this.form.reportType     = d.reportType     || this.form.reportType;
        this.form.clinicalStatus = d.clinicalStatus || this.form.clinicalStatus;
        this.form.hla            = d.hla            || '';
        this.form.notes          = d.notes          || '';

        this.form.bloodPressureSystolic  = vs.bloodPressureSystolic  || '';
        this.form.bloodPressureDiastolic = vs.bloodPressureDiastolic || '';
        this.form.heartRate              = vs.heartRate              || '';
        this.form.respiratoryRate        = vs.respiratoryRate        || '';
        this.form.temperature            = vs.temperature            || '';
        this.form.weight                 = vs.weight                 || '';
        this.form.height                 = vs.height                 || '';

        this.form.creatinine               = lb.creatinine               || '';
        this.form.glomerularFiltrationRate = lb.glomerularFiltrationRate || '';
        this.form.hemoglobin               = lb.hemoglobin               || '';
        this.form.platelets                = lb.platelets                || '';
        this.form.leucocytes               = lb.leucocytes               || '';
        this.form.sodium                   = lb.sodium                   || '';
        this.form.potassium                = lb.potassium                || '';
        this.form.alt                      = lb.alt                      || '';
        this.form.ast                      = lb.ast                      || '';
        this.form.bilirubin                = lb.bilirubin                || '';

        this.form.hiv           = se.hiv           ?? false;
        this.form.hepatitisB    = se.hepatitisB    ?? false;
        this.form.hepatitisC    = se.hepatitisC    ?? false;
        this.form.cmv           = se.cmv           ?? false;
        this.form.ebv           = se.ebv           ?? false;
        this.form.toxoplasmosis = se.toxoplasmosis ?? false;

        // Match organ by name if organs are loaded
        if (d.organName && this.organs.length) {
          const match = this.organs.find((o: any) => o.name === d.organName);
          if (match) this.form.organ = match._id;
        }

        this.xmlImportSuccess = true;
        this.cdr.detectChanges();
      });
    };
    reader.readAsText(file);
  }
}
