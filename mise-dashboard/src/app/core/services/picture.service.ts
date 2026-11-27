import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { from } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { Picture } from '../models/picture.model';
import { resizeImage } from '../utils/resize-image';

@Injectable({ providedIn: 'root' })
export class PictureService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/pictures`;

  list() {
    return this.http.get<Picture[]>(this.baseUrl);
  }

  /** Les photos sont réduites dans le navigateur avant l'envoi (voir resizeImage). */
  upload(files: File[]) {
    return from(Promise.all(files.map((file) => resizeImage(file)))).pipe(
      switchMap((resized) => {
        const formData = new FormData();
        for (const file of resized) formData.append('files[]', file);
        return this.http.post<Picture[]>(this.baseUrl, formData);
      }),
    );
  }

  link(id: number, ficheTechniqueId: number | null) {
    return this.http.patch<Picture>(`${this.baseUrl}/${id}`, { fiche_technique_id: ficheTechniqueId });
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
