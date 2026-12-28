import moment from 'moment';
import { DATE_FORMAT } from './constants';

export function fromStringToDate(str: string, inputFormat) {
  return moment(str, inputFormat).toDate();
}

export function fromDateToString(date: Date) {
  return moment(date).format(DATE_FORMAT.DISPLAY_FORMAT);
}
